import { WebSocketServer } from 'ws';
import { verifyToken } from '../utils/jwt.js';
import { getActiveSession, setActiveSession } from '../routes/attendance.js';
import Class from '../models/Class.js';
import Attendance from '../models/Attendance.js';
import url from 'url';

export const setupWebSocket = (server) => {
  const wss = new WebSocketServer({ noServer: true });

  // Handle upgrade
  server.on('upgrade', (request, socket, head) => {
    const pathname = url.parse(request.url).pathname;

    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, request) => {
    // Extract token from query parameter
    const params = new url.URL(request.url, `http://${request.headers.host}`).searchParams;
    const token = params.get('token');

    // Verify JWT
    if (!token) {
      ws.send(JSON.stringify({
        event: 'ERROR',
        data: { message: 'Unauthorized or invalid token' }
      }));
      ws.close();
      return;
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      ws.send(JSON.stringify({
        event: 'ERROR',
        data: { message: 'Unauthorized or invalid token' }
      }));
      ws.close();
      return;
    }

    // Attach user info to WebSocket
    ws.user = {
      userId: decoded.userId,
      role: decoded.role
    };

    console.log(`WebSocket connected: ${ws.user.role} (${ws.user.userId})`);

    // Handle incoming messages
    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        await handleWebSocketMessage(ws, message, wss);
      } catch (error) {
        ws.send(JSON.stringify({
          event: 'ERROR',
          data: { message: 'Invalid message format' }
        }));
      }
    });

    ws.on('close', () => {
      console.log(`WebSocket disconnected: ${ws.user.role} (${ws.user.userId})`);
    });
  });

  return wss;
};

const handleWebSocketMessage = async (ws, message, wss) => {
  const { event, data } = message;

  switch (event) {
    case 'ATTENDANCE_MARKED':
      await handleAttendanceMarked(ws, data, wss);
      break;
    
    case 'TODAY_SUMMARY':
      await handleTodaySummary(ws, wss);
      break;
    
    case 'MY_ATTENDANCE':
      await handleMyAttendance(ws);
      break;
    
    case 'DONE':
      await handleDone(ws, wss);
      break;
    
    default:
      ws.send(JSON.stringify({
        event: 'ERROR',
        data: { message: 'Unknown event' }
      }));
  }
};

// Event 1: ATTENDANCE_MARKED
const handleAttendanceMarked = async (ws, data, wss) => {
  // Verify teacher role
  if (ws.user.role !== 'teacher') {
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'Forbidden, teacher event only' }
    }));
    return;
  }

  // Check active session
  const activeSession = getActiveSession();
  if (!activeSession) {
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'No active attendance session' }
    }));
    return;
  }

  const { studentId, status } = data;

  // Update in-memory attendance
  activeSession.attendance[studentId] = status;

  // Broadcast to all connected clients
  const broadcast = JSON.stringify({
    event: 'ATTENDANCE_MARKED',
    data: {
      studentId,
      status
    }
  });

  wss.clients.forEach((client) => {
    if (client.readyState === 1) { // OPEN
      client.send(broadcast);
    }
  });
};

// Event 2: TODAY_SUMMARY
const handleTodaySummary = async (ws, wss) => {
  // Verify teacher role
  if (ws.user.role !== 'teacher') {
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'Forbidden, teacher event only' }
    }));
    return;
  }

  // Check active session
  const activeSession = getActiveSession();
  if (!activeSession) {
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'No active attendance session' }
    }));
    return;
  }

  // Calculate summary
  const attendanceValues = Object.values(activeSession.attendance);
  const present = attendanceValues.filter(status => status === 'present').length;
  const absent = attendanceValues.filter(status => status === 'absent').length;
  const total = attendanceValues.length;

  // Broadcast to all connected clients
  const broadcast = JSON.stringify({
    event: 'TODAY_SUMMARY',
    data: {
      present,
      absent,
      total
    }
  });

  wss.clients.forEach((client) => {
    if (client.readyState === 1) { // OPEN
      client.send(broadcast);
    }
  });
};

// Event 3: MY_ATTENDANCE
const handleMyAttendance = async (ws) => {
  // Verify student role
  if (ws.user.role !== 'student') {
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'Forbidden, student event only' }
    }));
    return;
  }

  // Check active session
  const activeSession = getActiveSession();
  if (!activeSession) {
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'No active attendance session' }
    }));
    return;
  }

  // Get student's attendance status
  const status = activeSession.attendance[ws.user.userId] || 'not yet updated';

  // Send response only to requesting student (unicast)
  ws.send(JSON.stringify({
    event: 'MY_ATTENDANCE',
    data: {
      status
    }
  }));
};

// Event 4: DONE
const handleDone = async (ws, wss) => {
  // Verify teacher role
  if (ws.user.role !== 'teacher') {
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'Forbidden, teacher event only' }
    }));
    return;
  }

  // Check active session
  const activeSession = getActiveSession();
  if (!activeSession) {
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'No active attendance session' }
    }));
    return;
  }

  try {
    // Get all students in active class
    const classDoc = await Class.findById(activeSession.classId);
    if (!classDoc) {
      ws.send(JSON.stringify({
        event: 'ERROR',
        data: { message: 'Class not found' }
      }));
      return;
    }

    // Mark absent students in memory
    classDoc.studentIds.forEach((studentId) => {
      const studentIdStr = studentId.toString();
      if (!activeSession.attendance[studentIdStr]) {
        activeSession.attendance[studentIdStr] = 'absent';
      }
    });

    // Persist to MongoDB
    const attendanceRecords = Object.entries(activeSession.attendance).map(([studentId, status]) => ({
      classId: activeSession.classId,
      studentId,
      status
    }));

    // Delete existing attendance records for this class (optional, depends on requirements)
    await Attendance.deleteMany({ classId: activeSession.classId });

    // Insert new records
    await Attendance.insertMany(attendanceRecords);

    // Calculate final summary
    const present = attendanceRecords.filter(r => r.status === 'present').length;
    const absent = attendanceRecords.filter(r => r.status === 'absent').length;
    const total = attendanceRecords.length;

    // Broadcast to all clients
    const broadcast = JSON.stringify({
      event: 'DONE',
      data: {
        message: 'Attendance persisted',
        present,
        absent,
        total
      }
    });

    wss.clients.forEach((client) => {
      if (client.readyState === 1) { // OPEN
        client.send(broadcast);
      }
    });

    // Clear memory - clean up active session
    setActiveSession(null);
  } catch (error) {
    console.error('Error in DONE handler:', error);
    ws.send(JSON.stringify({
      event: 'ERROR',
      data: { message: 'Failed to persist attendance' }
    }));
  }
};
