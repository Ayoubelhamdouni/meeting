// server.js (النسخة الكاملة والصحيحة)

const express = require('express');
const path = require('path');
const app = express();
const http = require('http').createServer(app);

// --- إعدادات Twilio ---
// ضع بياناتك السرية هنا (لا تظهر أبداً للمستخدم)
const ACCOUNT_SID = 'ACc84d45ff79182d5ecf508efb2831ce07';
const AUTH_TOKEN = '273989b70e91d0ad0a71e35f9280cf82';
const twilio = require('twilio')(ACCOUNT_SID, AUTH_TOKEN);
// ------------------------

app.use(express.static(path.join(__dirname)));

// --- نقطة النهاية الجديدة لـ Twilio ---
// عندما يطلب المتصفح هذا الرابط، نذهب لـ Twilio ونحضر بيانات مؤقتة
app.get('/get-ice-servers', async (req, res) => {
  try {
    // اطلب من Twilio إنشاء "توكن" مؤقت
    const token = await twilio.tokens.create();
    // أرسل خوادم ICE (STUN/TURN) من هذا التوكن إلى المتصفح
    res.json(token.iceServers);
  } catch (error) {
    console.error('خطأ في جلب بيانات Twilio:', error);
    res.status(500).send('فشل في الحصول على بيانات ICE');
  }
});
// ------------------------------------

const io = require('socket.io')(http, {
  cors: {
    origin: "*", 
    methods: ["GET", "POST"]
  }
});

io.on('connection', (socket) => {
  console.log('مستخدم جديد اتصل:', socket.id);
  
  // 1. تعديل "join-room" ليستقبل اسم الغرفة
  socket.on('join-room', (roomID) => {
    console.log(`مستخدم ${socket.id} انضم للغرفة: ${roomID}`);
    
    // 2. تخزين اسم الغرفة في "جلسة" السوكيت
    socket.roomID = roomID; 
    socket.join(roomID);
    
    // 3. منطق الاتصال
    const room = io.sockets.adapter.rooms.get(roomID);
    
    // ابحث عن مستخدم "آخر" في الغرفة
    const otherUser = Array.from(room).find(id => id !== socket.id);

    if (otherUser) {
      // إذا كان هناك شخص آخر، أمره ببدء "العرض"
      console.log(`إرسال 'start-offer' إلى المستخدم الجديد ${socket.id}`);
      // نرسل الأمر للمستخدم الجديد (الذي انضم للتو) لبدء الاتصال
      socket.emit('start-offer');
    }
  });

  // 4. تعديل جميع الأحداث الأخرى لتستخدم الغرفة المخزنة
  
  socket.on('offer', (offer) => {
    // أرسل العرض إلى كل شخص آخر في الغرفة
    socket.to(socket.roomID).except(socket.id).emit('offer', offer);
  });

  socket.on('answer', (answer) => {
    socket.to(socket.roomID).emit('answer', answer);
  });

  socket.on('candidate', (candidate) => {
    socket.to(socket.roomID).emit('candidate', candidate);
  });

  socket.on('disconnect', () => {
    console.log(`مستخدم ${socket.id} قطع الاتصال`);
    socket.to(socket.roomID).emit('user-disconnected');
  });
});

const PORT = 3000;
http.listen(PORT, () => {
  console.log(`خادم الإشارات والموقع يعملان على http://localhost:${PORT}`);
});