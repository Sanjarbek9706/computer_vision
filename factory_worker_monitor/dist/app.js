const $ = (id) => document.getElementById(id);
const els = {
  demo: $('demo-feed'), image: $('image-feed'), video: $('video-feed'), overlay: $('overlay'),
  feed: $('feed-wrap'), source: $('source-badge'), caption: $('feed-caption'), cameraLabel: $('camera-label'),
  feedTime: $('feed-time'), message: $('action-message'), file: $('file-input'), analyze: $('analyze'),
  start: $('start-camera'), api: $('api-url'), apiStatus: $('api-status'), status: $('system-status'),
  events: $('event-list'), eventsSource: $('events-source'), eventSummary: $('event-summary'),
};
let mode = 'demo';
let stream = null;
let objectUrl = null;
let detections = [];
const demoDetections = [
  { label: '작업자 01', confidence: .96, bbox: [.64, .38, .21, .42] },
];
const demoEvents = [
  { icon: '✓', tone: 'ok', title: '작업자 1명 표시', detail: '장비 한 대를 조립하는 생성된 데모 이미지입니다.', tag: 'A구역 · 데모', time: '데모' },
  { icon: '⬡', tone: 'info', title: '안전모 착용', detail: '데모 이미지의 작업자 1명이 안전모를 착용했습니다.', tag: 'A구역 · 데모', time: '데모' },
  { icon: 'i', tone: 'info', title: '모델 연결 대기 중', detail: '실제 분석을 사용하려면 API 주소를 저장하세요.', tag: '시스템 · 데모', time: '데모' },
];

function text(id, value) { $(id).textContent = value; }
function setMessage(message, tone = '') { els.message.textContent = message; els.message.className = 'action-message ' + tone; }
function setVisible(element, visible) { element.hidden = !visible; }
function updateClock() {
  const now = new Date();
  text('clock', new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short', timeZone: 'Asia/Seoul' }).format(now));
}
function renderEvents(events, real = false) {
  els.events.replaceChildren();
  events.forEach((event) => {
    const article = document.createElement('article'); article.className = 'event';
    const icon = document.createElement('span'); icon.className = 'event-icon ' + (event.tone || 'info'); icon.textContent = event.icon || 'i';
    const main = document.createElement('div'); main.className = 'event-main';
    const head = document.createElement('div'); head.className = 'event-head';
    const title = document.createElement('strong'); title.textContent = event.title || '이벤트';
    const time = document.createElement('small'); time.textContent = event.time || (real ? '방금' : '데모');
    head.append(title, time);
    const detail = document.createElement('p'); detail.textContent = event.detail || '';
    const tag = document.createElement('span'); tag.className = 'event-tag'; tag.textContent = event.tag || (real ? '모델 결과' : '데모');
    main.append(head, detail, tag); article.append(icon, main); els.events.append(article);
  });
  text('nav-event-count', String(events.length));
  text('event-summary', `${real ? '모델' : '데모'} 이벤트 ${events.length}건`);
  els.eventsSource.textContent = real ? '모델 결과' : '데모';
}
function setStats(workers, helmets, alerts, caption) {
  text('stat-workers', workers ?? '—');
  text('stat-helmet', helmets ?? '—');
  text('stat-alerts', alerts ?? '—');
  ['workers', 'helmet', 'alerts'].forEach((key) => text('stat-' + key + '-caption', caption));
}
function setCameraCount(active) {
  text('stat-cameras', active ? '1' : '0');
  text('stat-cameras-caption', active ? '로컬 카메라 켜짐' : '카메라 꺼짐');
}
function stopCamera() {
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = null; els.video.srcObject = null; els.video.pause(); setCameraCount(false);
  els.start.textContent = '카메라 켜기';
}
function releaseObjectUrl() { if (objectUrl) URL.revokeObjectURL(objectUrl); objectUrl = null; }
function setMode(next) {
  mode = next;
  setVisible(els.demo, next === 'demo');
  setVisible(els.image, next === 'image');
  setVisible(els.video, next === 'camera' || next === 'video');
  const label = { demo: '데모 이미지', image: '업로드한 이미지', video: '업로드한 영상', camera: '실시간 카메라' }[next];
  els.source.innerHTML = '<span></span> ' + label;
  els.caption.textContent = next === 'demo' ? '생성된 데모 사진 · 실제 카메라 영상 아님' : next === 'camera' ? '로컬 카메라 · 자동 분석 없음' : label + ' · 자동 분석 없음';
  els.feedTime.textContent = next === 'demo' ? '데모 이미지' : next === 'camera' ? '실시간 영상' : '파일 영상';
  els.cameraLabel.innerHTML = '<span></span> ' + (next === 'camera' ? '로컬 카메라' : next === 'demo' ? '데모 화면 · A구역' : '업로드한 파일');
  detections = next === 'demo' ? demoDetections : [];
  if (next === 'demo') {
    setStats(1, 1, 0, '데모 이미지 기준');
    renderEvents(demoEvents);
    els.status.lastElementChild.textContent = '데모 모드';
  } else {
    setStats(null, null, null, '분석 대기 중');
    renderEvents([{ icon: 'i', tone: 'info', title: '아직 분석하지 않았습니다', detail: '결과를 보려면 API 주소를 입력하고 ‘분석하기’를 누르세요.', tag: '로컬 이미지', time: '방금' }]);
    els.status.lastElementChild.textContent = '분석 대기 중';
  }
  requestAnimationFrame(drawOverlay);
}
function getSourceSize() {
  if (mode === 'image') return [els.image.naturalWidth || 1, els.image.naturalHeight || 1];
  if (mode === 'camera' || mode === 'video') return [els.video.videoWidth || 1, els.video.videoHeight || 1];
  return [els.demo.naturalWidth || 1672, els.demo.naturalHeight || 941];
}
function drawOverlay() {
  const canvas = els.overlay; const rect = els.feed.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(rect.width * dpr)); canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  const [sw, sh] = getSourceSize();
  const cover = window.matchMedia('(max-width: 760px)').matches;
  const scale = cover ? Math.max(rect.width / sw, rect.height / sh) : Math.min(rect.width / sw, rect.height / sh);
  const dw = sw * scale, dh = sh * scale, ox = (rect.width - dw) / 2, oy = (rect.height - dh) / 2;
  ctx.font = '700 12px Manrope, sans-serif'; ctx.lineWidth = 2;
  detections.forEach((d) => {
    if (!Array.isArray(d.bbox) || d.bbox.length !== 4) return;
    const normalized = d.bbox.every((n) => typeof n === 'number' && n >= 0 && n <= 1);
    const [bx, by, bw, bh] = d.bbox;
    const x = ox + (normalized ? bx * dw : bx * scale);
    const y = oy + (normalized ? by * dh : by * scale);
    const w = normalized ? bw * dw : bw * scale, h = normalized ? bh * dh : bh * scale;
    ctx.strokeStyle = '#70e6b6'; ctx.strokeRect(x, y, w, h);
    const label = String(d.label || '객체') + (Number.isFinite(Number(d.confidence)) ? ' · ' + Math.round(Number(d.confidence) * 100) + '%' : '');
    const labelWidth = ctx.measureText(label).width + 16;
    ctx.fillStyle = '#2ba77d'; ctx.fillRect(x, Math.max(0, y - 25), labelWidth, 25);
    ctx.fillStyle = '#fff'; ctx.fillText(label, x + 8, Math.max(17, y - 8));
  });
}
function resetDemo() {
  stopCamera(); els.video.removeAttribute('src'); els.video.load(); els.image.removeAttribute('src');
  releaseObjectUrl(); els.file.value = ''; setMode('demo'); setMessage('데모 화면을 표시하고 있습니다.');
}
async function startCamera() {
  if (mode === 'camera' && stream) { resetDemo(); return; }
  if (!navigator.mediaDevices?.getUserMedia) { setMessage('이 브라우저에서는 카메라를 사용할 수 없습니다. HTTPS 주소에서 열어 주세요.', 'error'); return; }
  stopCamera(); releaseObjectUrl();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    els.video.removeAttribute('src'); els.video.controls = false; els.video.srcObject = stream; await els.video.play();
    setMode('camera'); setCameraCount(true); els.start.textContent = '카메라 끄기';
    setMessage('카메라가 켜졌습니다. 현재 화면을 모델로 보내려면 ‘분석하기’를 누르세요.');
  } catch (error) { stopCamera(); setMessage('카메라 접근에 실패했습니다: ' + error.message, 'error'); }
}
function loadFile(file) {
  if (!file || !(file.type.startsWith('image/') || file.type.startsWith('video/'))) {
    setMessage('이미지 또는 영상 파일을 선택하세요.', 'error'); return;
  }
  stopCamera(); releaseObjectUrl(); objectUrl = URL.createObjectURL(file);
  if (file.type.startsWith('image/')) {
    els.image.onload = () => { setMode('image'); setMessage('이미지를 불러왔습니다. API 연결 후 ‘분석하기’를 누르세요.'); };
    els.image.onerror = () => setMessage('이미지를 열 수 없습니다.', 'error');
    els.image.src = objectUrl;
  } else {
    els.video.onloadedmetadata = () => { setMode('video'); setMessage('영상을 불러왔습니다. 현재 프레임을 분석합니다.'); };
    els.video.src = objectUrl; els.video.muted = true; els.video.controls = true; els.video.play().catch(() => {});
  }
}
async function getFrameBlob() {
  if (mode === 'image') {
    const response = await fetch(els.image.src); return response.blob();
  }
  const source = els.video;
  if (!source.videoWidth || !source.videoHeight) throw new Error('영상 프레임이 아직 준비되지 않았습니다.');
  const canvas = document.createElement('canvas'); canvas.width = source.videoWidth; canvas.height = source.videoHeight;
  canvas.getContext('2d').drawImage(source, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('프레임을 캡처하지 못했습니다.')), 'image/jpeg', .9));
}
function applyResult(data) {
  if (!data || typeof data !== 'object') throw new Error('API가 올바른 JSON 객체를 반환하지 않았습니다.');
  detections = Array.isArray(data.detections) ? data.detections : [];
  const count = (term) => detections.filter((d) => term.some((name) => String(d.label || '').toLowerCase().includes(name))).length;
  const summary = data.summary || {};
  const workers = Number.isFinite(Number(summary.workers)) ? Number(summary.workers) : count(['person', 'worker', 'ishchi', '작업자']);
  const helmets = Number.isFinite(Number(summary.helmets)) ? Number(summary.helmets) : count(['helmet', 'hardhat', 'kaska', '안전모']);
  const alerts = Number.isFinite(Number(summary.alerts)) ? Number(summary.alerts) : count(['no_helmet', 'no helmet', 'xavf', '미착용', '위험']);
  setStats(workers, helmets, alerts, '최근 모델 분석 결과');
  const events = Array.isArray(data.events) && data.events.length ? data.events.map((e) => ({
    icon: e.severity === 'warning' ? '!' : 'i', tone: e.severity === 'warning' ? 'warn' : 'info',
    title: String(e.title || e.label || '모델 이벤트'), detail: String(e.detail || e.message || ''),
    tag: '모델 결과', time: '방금',
  })) : [{ icon: '✓', tone: 'ok', title: '분석 완료', detail: `객체 ${detections.length}개를 찾았습니다.`, tag: '모델 결과', time: '방금' }];
  renderEvents(events, true); drawOverlay();
  els.status.lastElementChild.textContent = '모델 결과';
  setMessage('모델 분석을 완료했습니다.', 'success');
}
async function analyze() {
  if (mode === 'demo') { setMessage('먼저 카메라를 켜거나 이미지/영상을 업로드하세요.', 'error'); return; }
  const url = els.api.value.trim();
  if (!url) { setMessage('먼저 모델 API 주소를 입력하고 저장하세요.', 'error'); $('integration').scrollIntoView({ behavior: 'smooth' }); return; }
  try { new URL(url); } catch { setMessage('API 주소가 올바르지 않습니다.', 'error'); return; }
  els.analyze.disabled = true; els.analyze.textContent = '분석 중…'; setMessage('선택한 프레임을 모델에 전송하고 있습니다…');
  try {
    const form = new FormData(); form.append('image', await getFrameBlob(), 'frame.jpg');
    const response = await fetch(url, { method: 'POST', body: form });
    if (!response.ok) throw new Error('API 오류: HTTP ' + response.status);
    applyResult(await response.json());
  } catch (error) { setMessage('분석 실패: ' + error.message + '. API 및 CORS 설정을 확인하세요.', 'error'); }
  finally { els.analyze.disabled = false; els.analyze.textContent = '분석하기'; }
}
function setupNavigation() {
  const sidebar = document.querySelector('.sidebar');
  $('mobile-menu').addEventListener('click', () => {
    const open = sidebar.classList.toggle('open'); $('mobile-menu').setAttribute('aria-expanded', String(open));
  });
  document.querySelectorAll('.nav-link').forEach((link) => link.addEventListener('click', () => {
    document.querySelectorAll('.nav-link').forEach((item) => { item.classList.remove('active'); item.removeAttribute('aria-current'); });
    link.classList.add('active'); link.setAttribute('aria-current', 'page'); sidebar.classList.remove('open'); $('mobile-menu').setAttribute('aria-expanded', 'false');
  }));
}
function init() {
  setupNavigation(); updateClock(); setInterval(updateClock, 30_000);
  els.api.value = localStorage.getItem('factorywatch.apiUrl') || '';
  if (els.api.value) els.apiStatus.textContent = 'API 주소가 이 브라우저에 저장되어 있습니다';
  $('api-form').addEventListener('submit', (event) => {
    event.preventDefault(); const url = els.api.value.trim();
    if (url) { try { const parsed = new URL(url); if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error(); } catch { els.apiStatus.textContent = '올바른 HTTP(S) 주소를 입력하세요'; return; } }
    localStorage.setItem('factorywatch.apiUrl', url); els.apiStatus.textContent = url ? 'API 주소가 이 브라우저에 저장되었습니다' : 'API 주소를 삭제했습니다';
    setMessage(url ? 'API 주소를 저장했습니다. 이제 이미지를 분석할 수 있습니다.' : 'API 주소를 삭제했습니다.', url ? 'success' : '');
  });
  els.start.addEventListener('click', startCamera);
  $('upload-trigger').addEventListener('click', () => els.file.click());
  els.file.addEventListener('change', () => loadFile(els.file.files[0]));
  $('reset-demo').addEventListener('click', resetDemo);
  els.analyze.addEventListener('click', analyze);
  els.video.addEventListener('loadedmetadata', drawOverlay);
  els.image.addEventListener('load', drawOverlay);
  window.addEventListener('resize', drawOverlay);
  window.addEventListener('beforeunload', () => { stopCamera(); releaseObjectUrl(); });
  setCameraCount(false); setMode('demo');
}
init();
