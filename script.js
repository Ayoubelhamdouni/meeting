// script.js (أعلى الملف)

// 1. البحث عن معرّف الغرفة في الرابط
const urlParams = new URLSearchParams(window.location.search);
let roomID = urlParams.get('room');

// 2. إذا لم يكن هناك غرفة في الرابط، قم بإنشاء واحدة جديدة
if (!roomID) {
  // إنشاء ID عشوائي (مثل: room-abc123xyz)
  roomID = 'room-' + Math.random().toString(36).substr(2, 9);
  
  // 3. تحديث الرابط في المتصفح (دون إعادة تحميل الصفحة)
  // هذا يسمح لك بنسخ الرابط وإرساله للطرف الآخر
  const newUrl = window.location.pathname + '?room=' + roomID;
  history.pushState(null, '', newUrl);
}

console.log(`الانضمام إلى الغرفة: ${roomID}`);

// C:\xampp\htdocs\videochat\script.js

const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const statusDiv = document.getElementById('status');
const loadingSpinner = document.getElementById('loadingSpinner'); // جلب عنصر Spinner

// الاتصال بخادم الإشارات (Node.js) الذي يعمل على منفذ 3000
// السطر الجديد:
const socket = io(); // هذا يعني "اتصل بنفس الرابط الذي جئت منه"

let localStream;
let peerConnection;

let configuration; // سيتم جلب الإعدادات من الخادم

// 1. عند الاتصال بالخادم
socket.on('connect', () => {
  statusDiv.innerText = 'متصل بخادم الإشارات. جاري طلب الوصول للكاميرا...';
  hideSpinner(); // تأكد من إخفائه في البداية
  // لا تنضم للغرفة الآن، فقط اطلب الكاميرا أولاً
  startMedia();
});

// 3. تشغيل الكاميرا والميكروفون
async function startMedia() {
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localVideo.srcObject = localStream;
    if (localStream) {
      console.log('Local stream acquired successfully:', localStream);
      localStream.getTracks().forEach(track => console.log(`Local track acquired: ${track.kind} - ${track.id} (enabled: ${track.enabled})`));
    } else {
      console.error('Local stream is null or undefined after getUserMedia.');
    }

    // --- ⬇️ أضف هذا الكود الجديد هنا ⬇️ ---

    // 1. الحصول على الأزرار
    const muteButton = document.getElementById('muteButton');
    const videoButton = document.getElementById('videoButton');
    const hangupButton = document.getElementById('hangupButton');

    // 2. ربط زر كتم الصوت
    muteButton.addEventListener('click', () => {
      // احصل على مسار الصوت
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack.enabled) {
        audioTrack.enabled = false;
        muteButton.innerHTML = '<i class="fas fa-microphone-slash"></i>';
      } else {
        audioTrack.enabled = true;
        muteButton.innerHTML = '<i class="fas fa-microphone"></i>';
      }
    });

    // 3. ربط زر إيقاف الكاميرا
    videoButton.addEventListener('click', () => {
      // احصل على مسار الفيديو
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack.enabled) {
        videoTrack.enabled = false;
        videoButton.innerHTML = '<i class="fas fa-video-slash"></i>';
      } else {
        videoTrack.enabled = true;
        videoButton.innerHTML = '<i class="fas fa-video"></i>';
      }
    });

    // 4. ربط زر إنهاء المكالمة
    hangupButton.addEventListener('click', () => {
      if (peerConnection) {
        peerConnection.close();
      }
      socket.disconnect(); // قطع الاتصال بالخادم
      window.location.reload(); // إعادة تحميل الصفحة
    });

    // --- ⬆️ نهاية الكود المضاف ⬆️ ---
    
    statusDiv.innerText = 'تم الوصول للكاميرا. في انتظار مستخدم آخر...';
    showSpinner(); // أظهر الـ spinner عند انتظار مستخدم آخر
   socket.emit('join-room', roomID);
    
  } catch (error) {
    console.error('خطأ في الوصول للوسائط:', error);
    statusDiv.innerText = 'خطأ: لم يتم السماح بالوصول للكاميرا.';
    hideSpinner(); // أخفِ الـ spinner إذا فشل الوصول للكاميرا
  }
}

// ... (بقية الكود لا يتغير) ...

// 3. تهيئة اتصال WebRTC
async function createPeerConnection() {
  // أولاً، احصل على إعدادات ICE من الخادم
  console.log('Creating RTCPeerConnection with configuration:', configuration);
  peerConnection = new RTCPeerConnection(configuration);

  // إضافة البث المحلي للاتصال
  if (localStream) {
    localStream.getTracks().forEach(track => {
      console.log(`Adding local track to peer connection: ${track.kind} - ${track.id} (enabled: ${track.enabled})`);
      peerConnection.addTrack(track, localStream);
    });
  } else {
    console.error('localStream is not available when creating peer connection. Cannot add tracks.');
  }

  // عند استقبال البث من الطرف الآخر
  peerConnection.ontrack = (event) => {
    console.log('Received remote track:', event.track, 'from stream:', event.streams[0]);
    remoteVideo.srcObject = event.streams[0];
  };

  // مراقبة حالة اتصال ICE (للتأكد من أن الاتصال بين الطرفين يتم بشكل صحيح)
  peerConnection.oniceconnectionstatechange = () => {
    console.log('ICE connection state changed:', peerConnection.iceConnectionState);
    if (peerConnection.iceConnectionState === 'failed' || peerConnection.iceConnectionState === 'disconnected') {
      console.error('WebRTC ICE connection failed or disconnected!');
      statusDiv.innerText = 'فشل الاتصال! يرجى التحقق من الشبكة.';
    }
  };

  // مراقبة حالة الاتصال العام (أكثر شمولاً)
  peerConnection.onconnectionstatechange = () => {
    console.log('Peer connection state changed:', peerConnection.connectionState);
  };
  // عند العثور على "مرشح اتصال" (ICE Candidate)
  peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('candidate', event.candidate);
    }
  };
}

// 4. استلام أمر ببدء "العرض" (هذا للمستخدم الأول)
socket.on('start-offer', async () => {
  console.log('أنا المستخدم الأول، سأقوم بإنشاء العرض');
  console.log('Current localStream:', localStream); // تأكد من وجود البث المحلي
  statusDiv.innerText = 'تم العثور على مستخدم آخر! جاري إنشاء الاتصال...';
  await createPeerConnection();
  hideSpinner(); // أخفِ الـ spinner بمجرد بدء الاتصال
  const offer = await peerConnection.createOffer();
  await peerConnection.setLocalDescription(offer);
  socket.emit('offer', offer);
});

// 5. استلام "العرض" (هذا للمستخدم الثاني)
socket.on('offer', async (offer) => {
  console.log('أنا المستخدم الثاني، استلمت العرض');
  console.log('Received offer:', offer); // سجل العرض المستلم
  statusDiv.innerText = 'تم العثور على مستخدم آخر! جاري الرد على الاتصال...';
  await createPeerConnection();
  hideSpinner(); // أخفِ الـ spinner بمجرد بدء الاتصال
  await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
  
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  socket.emit('answer', answer);
});

// 6. استلام "الإجابة" (للمستخدم الأول)
socket.on('answer', async (answer) => {
  console.log('استلمت الإجابة');
  console.log('Received answer:', answer); // سجل الإجابة المستلمة
  await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
  // حالة الاتصال ستتغير عبر onconnectionstatechange
});

// 7. استلام "مرشح اتصال"
socket.on('candidate', async (candidate) => {
  if (peerConnection) {
    console.log('Received ICE candidate:', candidate);
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      console.log('ICE candidate added successfully.');
    } catch (e) {
      console.error('Error adding received ICE candidate:', e);
    }
  }
});

// 8. عند قطع اتصال الطرف الآخر
socket.on('user-disconnected', () => {
  statusDiv.innerText = 'الطرف الآخر قطع الاتصال.';
  showSpinner(); // أظهر الـ spinner مرة أخرى إذا قطع الطرف الآخر الاتصال
  remoteVideo.srcObject = null;
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
});

// دالة جديدة لجلب إعدادات ICE من الخادم
async function fetchIceServers() {
  try {
    const response = await fetch('/get-ice-servers');
    const iceServers = await response.json();
    configuration = { iceServers: iceServers };
  } catch (error) {
    console.error('فشل في جلب خوادم ICE:', error);
  }
}

// استدعاء الدالة عند تحميل الصفحة
fetchIceServers();

// دوال مساعدة لإظهار وإخفاء الـ spinner
function showSpinner() {
  loadingSpinner.classList.remove('hidden');
  loadingSpinner.classList.add('visible');
}

function hideSpinner() {
  loadingSpinner.classList.remove('visible');
  loadingSpinner.classList.add('hidden');
}