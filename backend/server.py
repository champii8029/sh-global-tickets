"""DK Incident Response - FastAPI backend
Auth JWT + Tickets + Telegram notifications
"""
import os
import uuid
import logging
import asyncio
from pathlib import Path
from datetime import datetime, timedelta, timezone
from typing import List, Optional

import jwt
import httpx
from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from pydantic import BaseModel, Field, EmailStr
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# ---------- Config ----------
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ.get("JWT_SECRET", "dev-secret")
JWT_ALG = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_MIN = int(os.environ.get("JWT_EXPIRE_MINUTES", 1440))
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@dk.local")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "Admin123!")
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()

# ---------- DB ----------
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

# ---------- App ----------
app = FastAPI(title="DK Incident Response API")
api = APIRouter(prefix="/api")

pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("dk")

# ---------- Constants ----------
ROLES = ["admin", "manager", "supervisor", "lider"]
STATUSES = ["abierto", "en_proceso", "cerrado"]
PRIORITIES = ["baja", "media", "alta", "critica"]
DEFAULT_DEPARTMENTS = ["IT", "Calidad", "Mantenimiento", "Produccion", "Seguridad", "RH"]
DEFAULT_LINES = ["Linea 1", "Linea 2", "Linea 3", "Almacen", "Oficinas"]


# ---------- Models ----------
class RegisterIn(BaseModel):
    email: str
    password: str
    full_name: str
    role: str = "lider"
    department: Optional[str] = None
    telegram_chat_id: Optional[str] = None


class LoginIn(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    department: Optional[str] = None
    telegram_chat_id: Optional[str] = None
    is_active: bool = True
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class TicketIn(BaseModel):
    title: str
    description: str
    department: str
    priority: str
    location: Optional[str] = None
    line: Optional[str] = None
    image_base64: Optional[str] = None  # data:image/jpeg;base64,...


class TicketUpdate(BaseModel):
    status: Optional[str] = None
    assigned_to: Optional[str] = None  # user id
    priority: Optional[str] = None


class CommentIn(BaseModel):
    text: str


class TelegramLinkIn(BaseModel):
    telegram_chat_id: str


class DepartmentIn(BaseModel):
    name: str


class ChatMessageIn(BaseModel):
    text: str
    image_base64: Optional[str] = None
    notify_telegram: bool = False


# ---------- Helpers ----------
def now() -> datetime:
    return datetime.now(timezone.utc)


def make_token(uid: str) -> str:
    payload = {
        "sub": uid,
        "exp": now() + timedelta(minutes=JWT_EXPIRE_MIN),
        "iat": now(),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def user_doc_to_out(u: dict) -> UserOut:
    return UserOut(
        id=u["id"],
        email=u["email"],
        full_name=u["full_name"],
        role=u["role"],
        department=u.get("department"),
        telegram_chat_id=u.get("telegram_chat_id"),
        is_active=u.get("is_active", True),
        created_at=u["created_at"],
    )


async def get_current_user(creds: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    if not creds:
        raise HTTPException(401, "No autenticado")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALG])
        uid = payload.get("sub")
    except jwt.PyJWTError:
        raise HTTPException(401, "Token invalido")
    user = await db.users.find_one({"id": uid}, {"_id": 0})
    if not user or not user.get("is_active", True):
        raise HTTPException(401, "Usuario no encontrado o inactivo")
    return user


def require_roles(*roles):
    async def _dep(user: dict = Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(403, f"Requiere rol: {','.join(roles)}")
        return user
    return _dep


# ---------- Telegram ----------
async def send_telegram(chat_id: str, text: str):
    """Send a Telegram message. Mocked if no token configured."""
    if not TELEGRAM_BOT_TOKEN:
        log.info(f"[TELEGRAM MOCK] to {chat_id}: {text[:80]}")
        return False
    if not chat_id:
        return False
    try:
        url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.post(url, json={
                "chat_id": chat_id,
                "text": text,
                "parse_mode": "HTML",
            })
            return r.status_code == 200
    except Exception as e:
        log.warning(f"Telegram send failed: {e}")
        return False


async def notify_department(department: str, text: str):
    """Notify all admins + users from the target department who have linked Telegram."""
    cursor = db.users.find(
        {
            "$or": [
                {"role": "admin"},
                {"department": department, "role": {"$in": ["manager", "supervisor"]}},
            ],
            "telegram_chat_id": {"$nin": [None, ""]},
            "is_active": True,
        },
        {"_id": 0, "telegram_chat_id": 1, "full_name": 1},
    )
    async for u in cursor:
        await send_telegram(u["telegram_chat_id"], text)


# ---------- Seed ----------
async def seed_initial_data():
    # Indexes
    await db.users.create_index("id", unique=True)
    await db.users.create_index("email", unique=True)
    await db.tickets.create_index("id", unique=True)
    await db.departments.create_index("name", unique=True)

    # Departments
    if await db.departments.count_documents({}) == 0:
        await db.departments.insert_many([
            {"id": str(uuid.uuid4()), "name": d, "created_at": now()}
            for d in DEFAULT_DEPARTMENTS
        ])
        log.info(f"Seeded {len(DEFAULT_DEPARTMENTS)} departments")

    # Lines
    if await db.lines.count_documents({}) == 0:
        await db.lines.insert_many([
            {"id": str(uuid.uuid4()), "name": l, "created_at": now()}
            for l in DEFAULT_LINES
        ])

    # Admin user
    existing = await db.users.find_one({"email": ADMIN_EMAIL})
    if not existing:
        uid = str(uuid.uuid4())
        await db.users.insert_one({
            "id": uid,
            "email": ADMIN_EMAIL,
            "full_name": "Administrador",
            "password_hash": pwd_ctx.hash(ADMIN_PASSWORD),
            "role": "admin",
            "department": "IT",
            "telegram_chat_id": None,
            "is_active": True,
            "created_at": now(),
        })
        log.info(f"Admin user created: {ADMIN_EMAIL}")

    # Demo users
    demos = [
        ("manager@dk.local", "Manager IT", "manager", "IT", "Manager123!"),
        ("tecnico@dk.local", "Tecnico IT", "supervisor", "IT", "Tecnico123!"),
        ("lider@dk.local", "Lider Produccion", "lider", "Produccion", "Lider123!"),
    ]
    for em, fn, rl, dp, pw in demos:
        if not await db.users.find_one({"email": em}):
            await db.users.insert_one({
                "id": str(uuid.uuid4()),
                "email": em,
                "full_name": fn,
                "password_hash": pwd_ctx.hash(pw),
                "role": rl,
                "department": dp,
                "telegram_chat_id": None,
                "is_active": True,
                "created_at": now(),
            })


# ---------- Routes: Auth ----------
@api.get("/")
async def root():
    return {"app": "DK Incident Response", "version": "1.0"}


@api.post("/auth/register", response_model=UserOut)
async def register(data: RegisterIn):
    if data.role not in ROLES:
        raise HTTPException(400, "Rol invalido")
    if await db.users.find_one({"email": data.email}):
        raise HTTPException(400, "Email ya registrado")
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "email": data.email,
        "full_name": data.full_name,
        "password_hash": pwd_ctx.hash(data.password),
        "role": data.role,
        "department": data.department,
        "telegram_chat_id": data.telegram_chat_id,
        "is_active": True,
        "created_at": now(),
    }
    await db.users.insert_one(doc)
    return user_doc_to_out(doc)


@api.post("/auth/login", response_model=TokenOut)
async def login(data: LoginIn):
    user = await db.users.find_one({"email": data.email}, {"_id": 0})
    if not user or not pwd_ctx.verify(data.password, user["password_hash"]):
        raise HTTPException(401, "Credenciales invalidas")
    if not user.get("is_active", True):
        raise HTTPException(403, "Usuario inactivo")
    token = make_token(user["id"])
    return TokenOut(access_token=token, user=user_doc_to_out(user))


@api.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(get_current_user)):
    return user_doc_to_out(user)


@api.put("/auth/telegram", response_model=UserOut)
async def link_telegram(data: TelegramLinkIn, user: dict = Depends(get_current_user)):
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"telegram_chat_id": data.telegram_chat_id}},
    )
    user["telegram_chat_id"] = data.telegram_chat_id
    # send test message
    await send_telegram(data.telegram_chat_id, f"✅ <b>Cuenta vinculada</b>\nHola {user['full_name']}, ahora recibirás notificaciones de DK Incident Response.")
    return user_doc_to_out(user)


# ---------- Routes: Users (admin) ----------
@api.get("/users", response_model=List[UserOut])
async def list_users(user: dict = Depends(require_roles("admin", "manager"))):
    cursor = db.users.find({}, {"_id": 0, "password_hash": 0})
    users = await cursor.to_list(1000)
    return [user_doc_to_out(u) for u in users]


@api.put("/users/{user_id}", response_model=UserOut)
async def update_user(user_id: str, data: dict, admin: dict = Depends(require_roles("admin"))):
    allowed = {"role", "department", "is_active", "full_name"}
    update = {k: v for k, v in data.items() if k in allowed}
    if "role" in update and update["role"] not in ROLES:
        raise HTTPException(400, "Rol invalido")
    if not update:
        raise HTTPException(400, "Sin cambios")
    res = await db.users.update_one({"id": user_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(404, "Usuario no encontrado")
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    return user_doc_to_out(u)


@api.delete("/users/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(require_roles("admin"))):
    if user_id == admin["id"]:
        raise HTTPException(400, "No puedes eliminarte a ti mismo")
    await db.users.delete_one({"id": user_id})
    return {"ok": True}


# ---------- Routes: Departments ----------
@api.get("/departments")
async def list_departments(user: dict = Depends(get_current_user)):
    cursor = db.departments.find({}, {"_id": 0})
    return await cursor.to_list(100)


@api.post("/departments")
async def create_department(data: DepartmentIn, admin: dict = Depends(require_roles("admin"))):
    if await db.departments.find_one({"name": data.name}):
        raise HTTPException(400, "Departamento ya existe")
    doc = {"id": str(uuid.uuid4()), "name": data.name, "created_at": now()}
    await db.departments.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}


@api.delete("/departments/{dept_id}")
async def delete_department(dept_id: str, admin: dict = Depends(require_roles("admin"))):
    await db.departments.delete_one({"id": dept_id})
    return {"ok": True}


@api.get("/lines")
async def list_lines(user: dict = Depends(get_current_user)):
    cursor = db.lines.find({}, {"_id": 0})
    return await cursor.to_list(100)


@api.post("/lines")
async def create_line(data: DepartmentIn, admin: dict = Depends(require_roles("admin"))):
    if await db.lines.find_one({"name": data.name}):
        raise HTTPException(400, "Linea ya existe")
    doc = {"id": str(uuid.uuid4()), "name": data.name, "created_at": now()}
    await db.lines.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}


@api.delete("/lines/{line_id}")
async def delete_line(line_id: str, admin: dict = Depends(require_roles("admin"))):
    await db.lines.delete_one({"id": line_id})
    return {"ok": True}


# ---------- Routes: Tickets ----------
@api.post("/tickets")
async def create_ticket(data: TicketIn, user: dict = Depends(get_current_user)):
    if data.priority not in PRIORITIES:
        raise HTTPException(400, "Prioridad invalida")
    tid = str(uuid.uuid4())
    short_id = f"TK-{(await db.tickets.count_documents({})) + 1:05d}"
    doc = {
        "id": tid,
        "short_id": short_id,
        "title": data.title,
        "description": data.description,
        "department": data.department,
        "priority": data.priority,
        "status": "abierto",
        "location": data.location,
        "line": data.line,
        "image_base64": data.image_base64,
        "created_by": {"id": user["id"], "full_name": user["full_name"], "email": user["email"]},
        "assigned_to": None,
        "comments": [],
        "history": [{"at": now().isoformat(), "by": user["full_name"], "action": "creado"}],
        "created_at": now(),
        "updated_at": now(),
    }
    await db.tickets.insert_one(doc)

    # Notify department
    msg = (
        f"🚨 <b>Nuevo Ticket {short_id}</b>\n"
        f"<b>{data.title}</b>\n"
        f"Depto: {data.department} · Prioridad: {data.priority.upper()}\n"
        f"Por: {user['full_name']}"
    )
    asyncio.create_task(notify_department(data.department, msg))

    doc.pop("_id", None)
    return doc


@api.get("/tickets")
async def list_tickets(
    status_f: Optional[str] = None,
    department: Optional[str] = None,
    priority: Optional[str] = None,
    assigned_to_me: bool = False,
    mine: bool = False,
    user: dict = Depends(get_current_user),
):
    q = {}
    # role-based scope
    if user["role"] == "lider":
        q["created_by.id"] = user["id"]
    elif user["role"] == "manager":
        q["department"] = user.get("department")
    # admin & supervisor see everything (filterable)

    if status_f:
        q["status"] = status_f
    if department:
        q["department"] = department
    if priority:
        q["priority"] = priority
    if assigned_to_me:
        q["assigned_to.id"] = user["id"]
    if mine:
        q["created_by.id"] = user["id"]

    cursor = db.tickets.find(q, {"_id": 0}).sort("created_at", -1).limit(500)
    return await cursor.to_list(500)


@api.get("/tickets/stats")
async def ticket_stats(user: dict = Depends(get_current_user)):
    q = {}
    if user["role"] == "lider":
        q["created_by.id"] = user["id"]
    elif user["role"] == "manager":
        q["department"] = user.get("department")

    total = await db.tickets.count_documents(q)
    by_status = {s: await db.tickets.count_documents({**q, "status": s}) for s in STATUSES}
    by_priority = {p: await db.tickets.count_documents({**q, "priority": p}) for p in PRIORITIES}
    return {"total": total, "by_status": by_status, "by_priority": by_priority}


@api.get("/tickets/{tid}")
async def get_ticket(tid: str, user: dict = Depends(get_current_user)):
    t = await db.tickets.find_one({"id": tid}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Ticket no encontrado")
    return t


@api.put("/tickets/{tid}")
async def update_ticket(tid: str, data: TicketUpdate, user: dict = Depends(get_current_user)):
    t = await db.tickets.find_one({"id": tid}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Ticket no encontrado")
    if user["role"] == "lider":
        raise HTTPException(403, "Los lideres no pueden modificar tickets")

    update = {"updated_at": now()}
    history = list(t.get("history", []))
    notif_lines = []

    if data.status:
        if data.status not in STATUSES:
            raise HTTPException(400, "Estado invalido")
        update["status"] = data.status
        history.append({"at": now().isoformat(), "by": user["full_name"], "action": f"estado → {data.status}"})
        notif_lines.append(f"Estado: {data.status}")

    if data.priority:
        if data.priority not in PRIORITIES:
            raise HTTPException(400, "Prioridad invalida")
        update["priority"] = data.priority
        history.append({"at": now().isoformat(), "by": user["full_name"], "action": f"prioridad → {data.priority}"})

    if data.assigned_to is not None:
        if data.assigned_to == "":
            update["assigned_to"] = None
            history.append({"at": now().isoformat(), "by": user["full_name"], "action": "desasignado"})
        else:
            u = await db.users.find_one({"id": data.assigned_to}, {"_id": 0})
            if not u:
                raise HTTPException(404, "Usuario asignado no encontrado")
            update["assigned_to"] = {"id": u["id"], "full_name": u["full_name"], "email": u["email"]}
            history.append({"at": now().isoformat(), "by": user["full_name"], "action": f"asignado a {u['full_name']}"})
            # notify assignee
            if u.get("telegram_chat_id"):
                asyncio.create_task(send_telegram(
                    u["telegram_chat_id"],
                    f"📌 <b>Ticket asignado</b>\n{t['short_id']}: {t['title']}\nPor: {user['full_name']}",
                ))

    update["history"] = history
    await db.tickets.update_one({"id": tid}, {"$set": update})

    # notify creator
    if notif_lines and t.get("created_by", {}).get("id") != user["id"]:
        creator = await db.users.find_one({"id": t["created_by"]["id"]}, {"_id": 0})
        if creator and creator.get("telegram_chat_id"):
            asyncio.create_task(send_telegram(
                creator["telegram_chat_id"],
                f"🔄 <b>Tu ticket {t['short_id']}</b>\n" + "\n".join(notif_lines),
            ))

    updated = await db.tickets.find_one({"id": tid}, {"_id": 0})
    return updated


@api.post("/tickets/{tid}/comments")
async def add_comment(tid: str, data: CommentIn, user: dict = Depends(get_current_user)):
    t = await db.tickets.find_one({"id": tid}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Ticket no encontrado")
    comment = {
        "id": str(uuid.uuid4()),
        "text": data.text,
        "by": {"id": user["id"], "full_name": user["full_name"]},
        "at": now().isoformat(),
    }
    await db.tickets.update_one(
        {"id": tid},
        {"$push": {"comments": comment}, "$set": {"updated_at": now()}},
    )
    return comment


@api.delete("/tickets/{tid}")
async def delete_ticket(tid: str, admin: dict = Depends(require_roles("admin"))):
    await db.tickets.delete_one({"id": tid})
    return {"ok": True}


# ---------- Telegram long polling (auto-link via /vincular email) ----------
_polling_task: Optional[asyncio.Task] = None


async def _process_telegram_update(update: dict):
    msg = update.get("message") or update.get("edited_message") or {}
    text = (msg.get("text") or "").strip()
    chat = msg.get("chat") or {}
    chat_id = str(chat.get("id", ""))
    if not chat_id or not text:
        return

    if text.startswith("/start"):
        await send_telegram(
            chat_id,
            "👋 <b>DK Incident Response</b>\n\nTu Chat ID es: <code>" + chat_id + "</code>\n\n"
            "Para vincular automáticamente tu cuenta, envía:\n"
            "<code>/vincular tu-email@dk.local</code>",
        )
        return

    if text.startswith("/vincular"):
        parts = text.split(maxsplit=1)
        if len(parts) < 2:
            await send_telegram(chat_id, "❌ Uso: <code>/vincular tu-email@dk.local</code>")
            return
        email = parts[1].strip().lower()
        u = await db.users.find_one({"email": email})
        if not u:
            await send_telegram(chat_id, f"❌ No encontré la cuenta <code>{email}</code>")
            return
        await db.users.update_one({"id": u["id"]}, {"$set": {"telegram_chat_id": chat_id}})
        await send_telegram(
            chat_id,
            f"✅ <b>Cuenta vinculada</b>\nHola {u['full_name']}, recibirás notificaciones de tickets de tu departamento.",
        )
        return

    if text.startswith("/id"):
        await send_telegram(chat_id, f"🆔 Tu Chat ID: <code>{chat_id}</code>")
        return


async def telegram_polling_loop():
    if not TELEGRAM_BOT_TOKEN:
        log.info("Telegram polling disabled (no token)")
        return
    log.info("Telegram polling started")
    offset = 0
    base = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}"
    async with httpx.AsyncClient(timeout=35) as c:
        while True:
            try:
                r = await c.get(f"{base}/getUpdates", params={"offset": offset, "timeout": 25})
                data = r.json()
                for upd in data.get("result", []):
                    offset = upd["update_id"] + 1
                    try:
                        await _process_telegram_update(upd)
                    except Exception as e:
                        log.warning(f"Update handler error: {e}")
            except Exception as e:
                log.warning(f"Telegram poll error: {e}")
                await asyncio.sleep(5)


# ---------- Routes: Department Chat ----------
def user_can_access_dept_chat(user: dict, department: str) -> bool:
    if user["role"] == "admin":
        return True
    return user.get("department") == department


@api.get("/chat/{department}/messages")
async def get_chat_messages(department: str, after: Optional[str] = None, user: dict = Depends(get_current_user)):
    if not user_can_access_dept_chat(user, department):
        raise HTTPException(403, "Sin acceso al chat de este departamento")
    q: dict = {"department": department}
    if after:
        try:
            after_dt = datetime.fromisoformat(after.replace("Z", "+00:00"))
            q["created_at"] = {"$gt": after_dt}
        except Exception:
            pass
    cursor = db.chat_messages.find(q, {"_id": 0}).sort("created_at", 1).limit(200)
    msgs = await cursor.to_list(200)
    return msgs


@api.post("/chat/{department}/messages")
async def post_chat_message(department: str, data: ChatMessageIn, user: dict = Depends(get_current_user)):
    if not user_can_access_dept_chat(user, department):
        raise HTTPException(403, "Sin acceso al chat de este departamento")
    msg = {
        "id": str(uuid.uuid4()),
        "department": department,
        "text": data.text,
        "image_base64": data.image_base64,
        "author": {"id": user["id"], "full_name": user["full_name"], "role": user["role"]},
        "created_at": now(),
    }
    await db.chat_messages.insert_one(msg)
    msg.pop("_id", None)

    if data.notify_telegram:
        notif = f"💬 <b>Chat {department}</b>\n<b>{user['full_name']}:</b> {data.text[:200]}"
        asyncio.create_task(notify_department(department, notif))
    return msg


# ---------- Telegram webhook (optional, for /start) ----------
@api.post("/telegram/webhook")
async def telegram_webhook(payload: dict):
    """Receive /start command to inform user of their chat_id"""
    msg = payload.get("message") or {}
    text = (msg.get("text") or "").strip()
    chat = msg.get("chat") or {}
    chat_id = str(chat.get("id", ""))
    if not chat_id:
        return {"ok": True}
    if text.startswith("/start") or text.startswith("/id"):
        await send_telegram(chat_id, f"🆔 Tu Chat ID es: <code>{chat_id}</code>\nCópialo y pégalo en tu perfil de DK Incident Response.")
    return {"ok": True}


# ---------- App wiring ----------
app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    await seed_initial_data()
    global _polling_task
    if TELEGRAM_BOT_TOKEN and _polling_task is None:
        _polling_task = asyncio.create_task(telegram_polling_loop())
    log.info("DK backend ready")


@app.on_event("shutdown")
async def on_shutdown():
    global _polling_task
    if _polling_task:
        _polling_task.cancel()
    client.close()
