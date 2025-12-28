# Live Attendance System

A complete backend system with WebSocket-based live attendance tracking.

## Tech Stack
- Node.js
- Express
- MongoDB & Mongoose
- WebSocket (ws)
- Zod (validation)
- JWT (authentication)
- bcrypt (password hashing)

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
Create a `.env` file in the root directory:
```
PORT=3000
MONGODB_URI=mongodb://localhost:27017/attendance-system
JWT_SECRET=your-secret-key-change-in-production
```

### 3. Start MongoDB
Make sure MongoDB is running on your local machine or update `MONGODB_URI` with your MongoDB connection string.

### 4. Start the Server
```bash
npm start
```

For development with auto-reload:
```bash
npm run dev
```

The server will start on `http://localhost:3000`

## API Endpoints

### Authentication

#### POST /auth/signup
Create a new user account.

**Request:**
```json
{
  "name": "Rahul",
  "email": "rahul@test.com",
  "password": "password123",
  "role": "student"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "_id": "...",
    "name": "Rahul",
    "email": "rahul@test.com",
    "role": "student"
  }
}
```

#### POST /auth/login
Login and receive JWT token.

**Request:**
```json
{
  "email": "rahul@test.com",
  "password": "password123"
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

#### GET /auth/me
Get current user info (requires authentication).

**Headers:**
```
Authorization: <JWT_TOKEN>
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "_id": "...",
    "name": "Rahul",
    "email": "rahul@test.com",
    "role": "student"
  }
}
```

### Class Management

#### POST /class
Create a new class (Teacher only).

**Headers:**
```
Authorization: <JWT_TOKEN>
```

**Request:**
```json
{
  "className": "Maths 101"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "_id": "...",
    "className": "Maths 101",
    "teacherId": "...",
    "studentIds": []
  }
}
```

#### POST /class/:id/add-student
Add a student to a class (Teacher only, must own class).

**Headers:**
```
Authorization: <JWT_TOKEN>
```

**Request:**
```json
{
  "studentId": "..."
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "_id": "...",
    "className": "Maths 101",
    "teacherId": "...",
    "studentIds": ["..."]
  }
}
```

#### GET /class/:id
Get class details with enrolled students.

**Headers:**
```
Authorization: <JWT_TOKEN>
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "_id": "...",
    "className": "Maths 101",
    "teacherId": "...",
    "students": [
      {
        "_id": "...",
        "name": "Rahul",
        "email": "rahul@test.com"
      }
    ]
  }
}
```

#### GET /students
Get all students (Teacher only).

**Headers:**
```
Authorization: <JWT_TOKEN>
```

**Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "_id": "...",
      "name": "Rahul",
      "email": "rahul@test.com"
    }
  ]
}
```

### Attendance

#### POST /attendance/start
Start a new attendance session (Teacher only).

**Headers:**
```
Authorization: <JWT_TOKEN>
```

**Request:**
```json
{
  "classId": "..."
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "classId": "...",
    "startedAt": "2025-03-11T10:00:00.000Z"
  }
}
```

#### GET /class/:id/my-attendance
Get student's attendance status (Student only).

**Headers:**
```
Authorization: <JWT_TOKEN>
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "classId": "...",
    "status": "present"
  }
}
```

## WebSocket API

### Connection
```
ws://localhost:3000/ws?token=<JWT_TOKEN>
```

### Message Format
All messages use JSON format:
```json
{
  "event": "EVENT_NAME",
  "data": { ... }
}
```

### Events

#### 1. ATTENDANCE_MARKED (Teacher → Broadcast)
Mark student attendance.

**Send:**
```json
{
  "event": "ATTENDANCE_MARKED",
  "data": {
    "studentId": "...",
    "status": "present"
  }
}
```

**Broadcast to all clients:**
```json
{
  "event": "ATTENDANCE_MARKED",
  "data": {
    "studentId": "...",
    "status": "present"
  }
}
```

#### 2. TODAY_SUMMARY (Teacher → Broadcast)
Get attendance summary.

**Send:**
```json
{
  "event": "TODAY_SUMMARY"
}
```

**Broadcast to all clients:**
```json
{
  "event": "TODAY_SUMMARY",
  "data": {
    "present": 18,
    "absent": 4,
    "total": 22
  }
}
```

#### 3. MY_ATTENDANCE (Student → Unicast)
Get own attendance status.

**Send:**
```json
{
  "event": "MY_ATTENDANCE"
}
```

**Response (only to requesting student):**
```json
{
  "event": "MY_ATTENDANCE",
  "data": {
    "status": "present"
  }
}
```

#### 4. DONE (Teacher → Persist → Broadcast)
Finalize and persist attendance to database.

**Send:**
```json
{
  "event": "DONE"
}
```

**Broadcast to all clients:**
```json
{
  "event": "DONE",
  "data": {
    "message": "Attendance persisted",
    "present": 18,
    "absent": 4,
    "total": 22
  }
}
```

### Error Responses

WebSocket errors follow this format:
```json
{
  "event": "ERROR",
  "data": {
    "message": "Error description"
  }
}
```

## Testing the System

### 1. Create Teacher and Student Accounts
```bash
# Create teacher
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Teacher","email":"teacher@test.com","password":"pass123","role":"teacher"}'

# Create students
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Student1","email":"student1@test.com","password":"pass123","role":"student"}'
```

### 2. Login and Get Tokens
```bash
# Login as teacher
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"teacher@test.com","password":"pass123"}'
```

### 3. Create Class and Add Students
```bash
# Create class
curl -X POST http://localhost:3000/class \
  -H "Authorization: <TEACHER_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"className":"Math 101"}'

# Add student to class
curl -X POST http://localhost:3000/class/<CLASS_ID>/add-student \
  -H "Authorization: <TEACHER_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"studentId":"<STUDENT_ID>"}'
```

### 4. Start Attendance Session
```bash
curl -X POST http://localhost:3000/attendance/start \
  -H "Authorization: <TEACHER_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"classId":"<CLASS_ID>"}'
```

### 5. Connect via WebSocket
Use a WebSocket client to connect:
```
ws://localhost:3000/ws?token=<JWT_TOKEN>
```

## Project Structure
```
.
├── models/
│   ├── User.js
│   ├── Class.js
│   └── Attendance.js
├── routes/
│   ├── auth.js
│   ├── class.js
│   └── attendance.js
├── middleware/
│   └── auth.js
├── validators/
│   └── schemas.js
├── utils/
│   └── jwt.js
├── websocket/
│   └── server.js
├── server.js
├── package.json
└── .env
```

## Notes
- Only ONE class session can be active at a time
- All WebSocket broadcasts go to all connected clients
- JWT tokens expire in 7 days
- Password hashing uses bcrypt with 10 salt rounds
- MongoDB ObjectIds are used for all references
