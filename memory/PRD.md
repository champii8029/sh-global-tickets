# DK Incident Response — PRD (MVP)

## Resumen
App móvil (Android) + Web para gestión de tickets/incidencias en planta manufacturera. Reemplaza la app actual basada en Docker en NAS Synology.

## Stack
- Backend: FastAPI + MongoDB (Motor async), JWT auth, bcrypt
- Frontend: Expo Router (React Native + Web), AsyncStorage
- Notificaciones: Telegram Bot API (MOCKED si no hay token)

## Roles
- **admin** – control total (usuarios, departamentos, líneas, todos los tickets)
- **manager** – ve/asigna tickets de su departamento
- **supervisor** (Técnico) – atiende tickets asignados, comenta, cambia estado
- **lider** – crea tickets, ve los suyos, comenta

## Features MVP (v1)
1. Auth: login, JWT, seed admin + 3 demo users, 6 departamentos, 5 líneas
2. Tickets: crear con depto/título/desc/prioridad/línea/ubicación/foto base64, lista filtrable, detalle con comentarios, asignación, cambio de estado, historial
3. Notificaciones Telegram: al crear ticket se notifica al depto correspondiente + admins (mocked sin token); al asignar se notifica al asignado; al cambiar estado se notifica al creador
4. Perfil: vinculación de Telegram Chat ID por usuario
5. Admin: gestión de usuarios (rol, activo), departamentos
6. UI: tema oscuro industrial SCADA + Linear, Spanish localized

## Endpoints `/api/*`
- `POST /auth/login`, `POST /auth/register`, `GET /auth/me`, `PUT /auth/telegram`
- `GET/POST/PUT/DELETE /users`, `GET/POST/DELETE /departments`, `GET/POST/DELETE /lines`
- `GET/POST /tickets`, `GET/PUT/DELETE /tickets/{id}`, `GET /tickets/stats`, `POST /tickets/{id}/comments`
- `POST /telegram/webhook`

## Próximas iteraciones
- Migrar de MongoDB a MySQL para deploy en Synology
- Notificaciones por correo (SendGrid/Resend/SMTP)
- Adjuntar múltiples fotos
- Dashboard con KPIs avanzados
- Exportar reportes PDF/Excel
