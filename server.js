import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import http from 'http';
import authRoutes from './routes/auth.js';
import classRoutes from './routes/class.js';
import attendanceRoutes from './routes/attendance.js';
import { setupWebSocket } from './websocket/server.js';
import User from './models/User.js';
import { authenticate, requireRole } from './middleware/auth.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/attendance-system';

// Middleware
app.use(express.json());

// Routes
app.use('/auth', authRoutes);
app.use('/class', classRoutes);
app.use('/attendance', attendanceRoutes);

// GET /students route (teacher only)
app.get('/students', authenticate, requireRole('teacher'), async (req, res) => {
  try {
    const students = await User.find({ role: 'student' }).select('_id name email');
    return res.status(200).json({
      success: true,
      data: students
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ success: true, message: 'Server is running' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// Create HTTP server
const server = http.createServer(app);

// Setup WebSocket
setupWebSocket(server);

// Connect to MongoDB and start server
mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('✅ Connected to MongoDB');
    server.listen(PORT, () => {
      console.log('\n🚀 Server is running!');
      console.log(`📍 HTTP API: http://localhost:${PORT}`);
      console.log(`🔌 WebSocket: ws://localhost:${PORT}/ws?token=<JWT_TOKEN>`);
      console.log(`\n💡 Tip: Check README.md for API documentation\n`);
    });
  })
  .catch((error) => {
    console.error('⚠️  MongoDB connection failed:', error.message);
    console.log('\n📌 Starting in DEMO MODE without MongoDB...');
    console.log('Note: Data will not persist. Install MongoDB for production use.\n');
    
    // Start server anyway for demo
    server.listen(PORT, () => {
      console.log('🚀 Server is running in DEMO MODE!');
      console.log(`📍 HTTP API: http://localhost:${PORT}`);
      console.log(`🔌 WebSocket: ws://localhost:${PORT}/ws?token=<JWT_TOKEN>`);
      console.log(`\n⚠️  WARNING: MongoDB is not connected. Some features may not work.`);
      console.log(`To use full features, install MongoDB: https://www.mongodb.com/try/download/community\n`);
    });
  });
