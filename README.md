# SH Global · Tickets — App de Gestión de Incidencias en Planta

App móvil (Android) + Web para gestión de tickets/incidencias en planta manufacturera, con chat por departamento y notificaciones Telegram.

> **Reemplaza** la versión anterior en Docker del NAS Synology.

---

## 📑 Tabla de Contenido
1. [Stack Tecnológico](#-stack-tecnológico)
2. [Estructura del proyecto](#-estructura-del-proyecto)
3. [Variables de Entorno](#-variables-de-entorno)
4. [Base de datos & Migración a MySQL](#-base-de-datos--migración-a-mysql)
5. [Cómo correr localmente](#-cómo-correr-localmente-desarrollo)
6. [Compilar APK con Android Studio](#-compilar-apk-con-android-studio)
7. [Despliegue en NAS Synology](#-despliegue-en-nas-synology)
8. [Telegram Bot](#-telegram-bot)
9. [API Endpoints](#-api-endpoints)
10. [Roles y permisos](#-roles-y-permisos)
11. [Cuentas seed](#-cuentas-seed)

---

## 🏗️ Stack Tecnológico

| Capa | Tecnología |
|------|-----------|
| Frontend | Expo SDK 54 (React Native + Web) – Expo Router |
| Backend | FastAPI + Motor (MongoDB async) + Uvicorn |
| Auth | JWT (PyJWT) + bcrypt (passlib) |
| DB (dev) | MongoDB 6+ |
| DB (prod NAS) | MySQL 8 (script de migración incluido) |
| Notif. | Telegram Bot API (long polling) |
| Storage img | Base64 en DB (sin S3 ni filesystem externo) |

---

## 📁 Estructura del proyecto

```
/app
├── backend/
│   ├── server.py            # Toda la lógica de API
│   ├── requirements.txt
│   └── .env                 # MONGO_URL, JWT_SECRET, ADMIN_*, TELEGRAM_BOT_TOKEN
├── frontend/
│   ├── app/                 # Expo Router – pantallas
│   │   ├── _layout.tsx
│   │   ├── index.tsx        # Splash redirect
│   │   ├── login.tsx
│   │   ├── (app)/           # Área autenticada con tabs
│   │   │   ├── _layout.tsx  # Tabs: Inicio/Tickets/Crear/Chat/Admin/Perfil
│   │   │   ├── index.tsx    # Dashboard
│   │   │   ├── tickets.tsx
│   │   │   ├── create.tsx
│   │   │   ├── chat.tsx     # Chat por depto
│   │   │   ├── admin.tsx
│   │   │   └── profile.tsx
│   │   └── ticket/[id].tsx  # Detalle de ticket
│   ├── src/
│   │   ├── api.ts           # Cliente HTTP
│   │   ├── auth.tsx         # Provider JWT
│   │   └── theme.ts
│   ├── assets/images/sh-logo.png
│   ├── app.json             # Config Expo (nombre, ícono, permisos)
│   └── .env                 # EXPO_PUBLIC_BACKEND_URL
└── README.md
```

---

## 🔐 Variables de Entorno

### `backend/.env`

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `MONGO_URL` | URL conexión MongoDB | `mongodb://localhost:27017` |
| `DB_NAME` | Nombre de base | `dk_incident_response` |
| `JWT_SECRET` | Clave para firmar JWT (cámbiala en prod!) | `un-secreto-largo-aleatorio` |
| `JWT_ALGORITHM` | Algoritmo JWT | `HS256` |
| `JWT_EXPIRE_MINUTES` | Vida del token | `1440` (24h) |
| `ADMIN_EMAIL` | Email del admin seed | `admin@dk.local` |
| `ADMIN_PASSWORD` | Pass del admin seed | `Admin123!` |
| `TELEGRAM_BOT_TOKEN` | Token del bot Telegram (vacío = mock) | `8700361220:AAG...` |

### `frontend/.env`

| Variable | Descripción |
|----------|-------------|
| `EXPO_PUBLIC_BACKEND_URL` | URL del backend (ej. `https://tickets.mi-nas.com`) |

> ⚠️ **No tocar** `EXPO_PACKAGER_PROXY_URL` ni `EXPO_PACKAGER_HOSTNAME` (las gestiona la plataforma).

---

## 💾 Base de datos & Migración a MySQL

### Desarrollo: MongoDB
No requiere setup de tablas. El backend crea colecciones e índices al arrancar.

**Colecciones que crea automáticamente:**
- `users` – usuarios y autenticación
- `tickets` – tickets con historial y comentarios embebidos
- `departments` – departamentos
- `lines` – líneas/áreas de la planta
- `chat_messages` – mensajes del chat por depto

### Producción (NAS Synology): MySQL 8

Crea la base y las tablas con este script SQL antes de migrar:

```sql
CREATE DATABASE sh_tickets CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE sh_tickets;

CREATE TABLE users (
  id            CHAR(36) PRIMARY KEY,
  email         VARCHAR(190) UNIQUE NOT NULL,
  full_name     VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('admin','manager','supervisor','lider') NOT NULL,
  department    VARCHAR(100),
  telegram_chat_id VARCHAR(50),
  is_active     BOOLEAN DEFAULT TRUE,
  created_at    DATETIME NOT NULL
);

CREATE TABLE departments (
  id         CHAR(36) PRIMARY KEY,
  name       VARCHAR(100) UNIQUE NOT NULL,
  created_at DATETIME NOT NULL
);

CREATE TABLE lines (
  id         CHAR(36) PRIMARY KEY,
  name       VARCHAR(100) UNIQUE NOT NULL,
  created_at DATETIME NOT NULL
);

CREATE TABLE tickets (
  id            CHAR(36) PRIMARY KEY,
  short_id      VARCHAR(20) UNIQUE NOT NULL,
  title         VARCHAR(255) NOT NULL,
  description   TEXT,
  department    VARCHAR(100) NOT NULL,
  priority      ENUM('baja','media','alta','critica') NOT NULL,
  status        ENUM('abierto','en_proceso','cerrado') NOT NULL DEFAULT 'abierto',
  location      VARCHAR(255),
  line          VARCHAR(100),
  image_base64  LONGTEXT,
  created_by_id CHAR(36) NOT NULL,
  assigned_to_id CHAR(36),
  created_at    DATETIME NOT NULL,
  updated_at    DATETIME NOT NULL,
  INDEX idx_status (status),
  INDEX idx_dept   (department),
  INDEX idx_created_by (created_by_id),
  INDEX idx_assigned (assigned_to_id)
);

CREATE TABLE ticket_comments (
  id        CHAR(36) PRIMARY KEY,
  ticket_id CHAR(36) NOT NULL,
  author_id CHAR(36) NOT NULL,
  text      TEXT,
  created_at DATETIME NOT NULL,
  INDEX idx_ticket (ticket_id),
  FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
);

CREATE TABLE ticket_history (
  id        CHAR(36) PRIMARY KEY,
  ticket_id CHAR(36) NOT NULL,
  by_name   VARCHAR(190),
  action    VARCHAR(255),
  at        DATETIME NOT NULL,
  INDEX idx_ticket (ticket_id),
  FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
);

CREATE TABLE chat_messages (
  id           CHAR(36) PRIMARY KEY,
  department   VARCHAR(100) NOT NULL,
  author_id    CHAR(36) NOT NULL,
  text         TEXT,
  image_base64 LONGTEXT,
  created_at   DATETIME NOT NULL,
  INDEX idx_dept_time (department, created_at)
);
```

> Cuando se haga el switch a MySQL, hay que reemplazar `motor` por `aiomysql`/`SQLAlchemy async` en `server.py`. Pídeme el diff cuando estés listo para producción.

---

## 🚀 Cómo correr localmente (desarrollo)

### Pre-requisitos
- Python 3.11+
- Node 18+ y Yarn
- MongoDB 6+ (o Docker: `docker run -d -p 27017:27017 mongo`)

### Backend

```bash
cd /app/backend
pip install -r requirements.txt
# Edita .env con tus valores
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

API quedará en `http://localhost:8001/api/`.

### Frontend (web + Expo Go)

```bash
cd /app/frontend
yarn install
# Edita .env: EXPO_PUBLIC_BACKEND_URL=http://localhost:8001
yarn start            # Abre QR para Expo Go
# o
yarn web              # Versión web en http://localhost:3000
```

---

## 📱 Compilar APK con Android Studio

### Opción A (recomendada): usar el botón **Publish** de Emergent
1. Esquina superior derecha del editor → **Publish**
2. Selecciona Android → te genera y descarga el APK.

### Opción B: compilar localmente

```bash
cd /app/frontend

# 1. Genera el proyecto Android nativo
npx expo prebuild --platform android --clean

# 2. (Solo primera vez) Cambia EXPO_PUBLIC_BACKEND_URL a la URL pública del backend
# en /app/frontend/.env

# 3. Compila el APK
cd android
./gradlew assembleRelease
# APK queda en: android/app/build/outputs/apk/release/app-release.apk
```

### Opción C: abrir en Android Studio
1. Ejecuta el paso 1 de la opción B (`npx expo prebuild`).
2. Abre **Android Studio** → **Open** → selecciona la carpeta `/app/frontend/android`.
3. Espera a que Gradle sincronice (~5 min la 1era vez).
4. Menú **Build** → **Build Bundle(s) / APK(s)** → **Build APK(s)**.
5. Cuando termine, te muestra un link "locate" para encontrar el APK.

> **Firma del APK:** para producción debes generar un keystore y configurarlo en `android/app/build.gradle`. Para pruebas internas, el APK de debug funciona.

---

## 🖥️ Despliegue en NAS Synology

### Arquitectura recomendada
```
┌────────────────────────────────────────┐
│  Synology NAS                          │
│  ┌──────────┐   ┌──────────┐           │
│  │ MariaDB/ │   │ FastAPI  │           │
│  │ MySQL    │←──│ uvicorn  │←─ :8001   │
│  │ :3306    │   └──────────┘           │
│  └──────────┘        ↑                  │
│                      │                  │
│              Web Station / nginx reverse│
│              proxy :443 → backend:8001  │
└────────────────────────────────────────┘
                      ↑ HTTPS
              📱 APK / 🌐 Web
```

### Pasos
1. **Instala MariaDB 10** (paquete oficial Synology) → crea base con el SQL de arriba.
2. **Crea un Python Virtual Environment** vía **Python Server** o por SSH:
   ```bash
   ssh admin@tu-nas
   cd /volume1/web/sh-tickets
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```
3. **Crea servicio** con DSM Task Scheduler o `pm2`:
   ```bash
   uvicorn server:app --host 0.0.0.0 --port 8001
   ```
4. **Reverse proxy HTTPS** con Web Station:
   - Source: `tickets.mi-dominio.com` (puerto 443)
   - Destination: `localhost:8001`
   - Habilita certificado Let's Encrypt en DSM → Control Panel → Security
5. **Variables de entorno** en `/volume1/web/sh-tickets/.env` con `MONGO_URL` (si sigues con Mongo) o credenciales MySQL.
6. **Frontend Web**: ejecuta `yarn build` y copia el output a `Web Station` (carpeta www).
7. **APK**: distribuye el APK firmado a los usuarios por MDM, link de descarga interno o Google Play interno.

---

## 🤖 Telegram Bot

**Bot configurado:** `@DLP_SHGLOBAL_Bot` (token en `backend/.env`).

### Comandos disponibles para usuarios
| Comando | Acción |
|---------|--------|
| `/start` | Recibe tu Chat ID + instrucciones |
| `/vincular email@dk.local` | Vincula tu Telegram con tu cuenta de la app |
| `/id` | Muestra solo tu Chat ID |

### Eventos que generan notificación
| Evento | Destinatarios |
|--------|---------------|
| Nuevo ticket creado | Admins + Managers/Supervisores del depto del ticket |
| Ticket asignado | Técnico asignado |
| Cambio de estado / prioridad | Creador del ticket |
| Mensaje de chat con "TG" activado | Miembros del chat con Telegram vinculado |

### Para usar otro bot
Edita `backend/.env` → `TELEGRAM_BOT_TOKEN=tu-nuevo-token` → reinicia backend.

---

## 📡 API Endpoints

Todos prefijados con `/api`.

### Auth
- `POST /auth/login` `{email, password}` → `{access_token, user}`
- `POST /auth/register` `{email, password, full_name, role, department}` → `UserOut`
- `GET /auth/me` (Bearer) → `UserOut`
- `PUT /auth/telegram` `{telegram_chat_id}` → `UserOut`

### Tickets
- `GET /tickets?status_f=&department=&priority=&assigned_to_me=&mine=`
- `POST /tickets` `{title, description, department, priority, location?, line?, image_base64?}`
- `GET /tickets/{id}`
- `PUT /tickets/{id}` `{status?, assigned_to?, priority?}` (admin/manager/supervisor)
- `DELETE /tickets/{id}` (admin)
- `POST /tickets/{id}/comments` `{text}`
- `GET /tickets/stats` → `{total, by_status, by_priority}`

### Chat
- `GET /chat/{department}/messages?after=<ISO>` (incremental polling)
- `POST /chat/{department}/messages` `{text, image_base64?, notify_telegram?}`

### Catálogos
- `GET /departments`, `POST /departments` (admin), `DELETE /departments/{id}` (admin)
- `GET /lines`, `POST /lines` (admin), `DELETE /lines/{id}` (admin)

### Admin
- `GET /users` (admin/manager)
- `PUT /users/{id}` `{role?, department?, is_active?, full_name?}` (admin)
- `DELETE /users/{id}` (admin)

---

## 🛡️ Roles y permisos

| Rol | Ver tickets | Crear ticket | Modificar ticket | Asignar | Chat | Admin |
|-----|-------------|--------------|------------------|---------|------|-------|
| **admin** | Todos | ✅ | ✅ | ✅ | Todos los deptos | ✅ |
| **manager** | Su depto | ✅ | ✅ | ✅ (su depto) | Su depto | ❌ |
| **supervisor** (técnico) | Asignados/Todos | ✅ | ✅ (estado, comentar) | ❌ | Su depto | ❌ |
| **lider** | Solo los que él creó | ✅ | ❌ (solo comentar) | ❌ | Su depto | ❌ |

---

## 👤 Cuentas seed (creadas automáticamente)

| Email | Password | Rol | Depto |
|-------|----------|-----|-------|
| `admin@dk.local` | `Admin123!` | admin | IT |
| `manager@dk.local` | `Manager123!` | manager | IT |
| `tecnico@dk.local` | `Tecnico123!` | supervisor | IT |
| `lider@dk.local` | `Lider123!` | lider | Produccion |

> **🔒 IMPORTANTE en producción:** cambia `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `backend/.env` antes del primer arranque, y elimina los usuarios demo desde el panel Admin.

---

## 🆘 Soporte

Si algo falla:
1. **Backend no levanta** → revisa `MONGO_URL` y que MongoDB esté corriendo.
2. **Frontend no se conecta** → verifica `EXPO_PUBLIC_BACKEND_URL` en `frontend/.env` y que coincida con la URL real del backend.
3. **Telegram no envía** → revisa que `TELEGRAM_BOT_TOKEN` esté bien en `backend/.env` y reinicia el backend. Confirma que tus usuarios hayan ejecutado `/start` o `/vincular` con el bot.
4. **APK Build falla** → ejecuta `npx expo doctor` y `npx expo install --fix`.

---

**Desarrollado para SH Global · v1.0** — Mayo 2026
