// ==========================================
// 1. BASE DE DATOS INDEXEDDB & ESTADO GLOBAL
// ==========================================
const DB_NAME = 'PinckNailsDB';
const DB_VERSION = 1;
let db;

const DEFAULT_CONFIG = {
  id: 'main',
  openTime: '09:30',
  closeTime: '19:30',
  breakStart: '13:30',
  breakEnd: '14:30',
  workDays: [1, 2, 3, 4, 5, 6], // 1=Lun ... 6=Sáb, 0=Dom
  blockedDates: []
};

const DEFAULT_SERVICES = [
  { id: 'srv1', name: 'Esmaltado Permanente', price: 15000, duration: 60 },
  { id: 'srv2', name: 'Baño de Acrílico / Polygel', price: 22000, duration: 90 },
  { id: 'srv3', name: 'Esculpidas / Soft Gel', price: 28000, duration: 120 },
  { id: 'srv4', name: 'Retiro + Manicura Rusa', price: 12000, duration: 60 }
];

let state = {
  appointments: [],
  clients: [],
  services: [],
  expenses: [],
  config: { ...DEFAULT_CONFIG },
  selectedDate: getLocalDateStr(new Date()),
  calMonth: new Date().getMonth(),
  calYear: new Date().getFullYear(),
  waCurrentAppt: null
};

// Registro Service Worker PWA
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Inicialización IndexedDB
function initDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains('appointments')) database.createObjectStore('appointments', { keyPath: 'id' });
      if (!database.objectStoreNames.contains('clients')) database.createObjectStore('clients', { keyPath: 'id' });
      if (!database.objectStoreNames.contains('services')) database.createObjectStore('services', { keyPath: 'id' });
      if (!database.objectStoreNames.contains('expenses')) database.createObjectStore('expenses', { keyPath: 'id' });
      if (!database.objectStoreNames.contains('config')) database.createObjectStore('config', { keyPath: 'id' });
    };
    req.onsuccess = (e) => {
      db = e.target.result;
      resolve();
    };
    req.onerror = (e) => reject(e);
  });
}

function dbGetAll(storeName) {
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
  });
}

function dbPut(storeName, item) {
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
  });
}

function dbDelete(storeName, id) {
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
  });
}

// ==========================================
// 2. UTILIDADES DE FORMATO Y FECHAS
// ==========================================
function formatCLP(num) {
  return '$' + Math.round(Number(num) || 0).toLocaleString('es-CL');
}

function getLocalDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function timeToMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(mins) {
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function cleanPhone(phone) {
  let digits = String(phone).replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('9')) digits = '56' + digits;
  if (digits.length === 8) digits = '569' + digits;
  return digits;
}

// ==========================================
// 3. CARGA INICIAL Y NAVEGACIÓN
// ==========================================
async function bootApp() {
  await initDB();
  state.appointments = await dbGetAll('appointments');
  state.clients = await dbGetAll('clients');
  state.services = await dbGetAll('services');
  state.expenses = await dbGetAll('expenses');
  const configs = await dbGetAll('config');

  if (configs.length > 0) {
    state.config = configs[0];
  } else {
    await dbPut('config', DEFAULT_CONFIG);
  }

  if (state.services.length === 0) {
    for (const s of DEFAULT_SERVICES) await dbPut('services', s);
    state.services = [...DEFAULT_SERVICES];
  }

  document.getElementById('finance-month-picker').value = state.selectedDate.slice(0, 7);
  document.getElementById('ios-date-picker').value = state.selectedDate;
  renderAll();
}

function renderAll() {
  renderHomeView();
  renderCalendar();
  renderAgendaList();
  renderClientsList();
  renderFinanceView();
  renderConfigView();
}

function switchTab(tabName) {
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.tab-item').forEach(b => b.classList.remove('active'));
  document.getElementById(`view-${tabName}`).classList.add('active');
  document.querySelector(`.tab-item[data-tab="${tabName}"]`).classList.add('active');
  renderAll();
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

// ==========================================
// 4. VISTA INICIO
// ==========================================
function renderHomeView() {
  const todayStr = getLocalDateStr(new Date());
  const dateObj = new Date();
  document.getElementById('today-date-label').textContent = dateObj.toLocaleDateString('es-CL', {
    weekday: 'long', day: 'numeric', month: 'long'
  }).toUpperCase();

  const todayAppts = state.appointments
    .filter(a => a.date === todayStr)
    .sort((a, b) => a.start.localeCompare(b.start));

  const realizedToday = todayAppts.filter(a => a.status === 'Realizada');
  const totalSales = realizedToday.reduce((sum, a) => sum + Number(a.price), 0);
  const bossComm = totalSales * 0.35;
  const myEarn = totalSales * 0.65;

  document.getElementById('home-total-sales').textContent = formatCLP(totalSales);
  document.getElementById('home-boss-comm').textContent = `Jefa (35%): ${formatCLP(bossComm)}`;
  document.getElementById('home-my-earn').textContent = formatCLP(myEarn);
  document.getElementById('home-appt-count').textContent = `${todayAppts.length} cita(s) agendada(s)`;

  const container = document.getElementById('home-today-list');
  if (todayAppts.length === 0) {
    container.innerHTML = `<div class="card" style="text-align:center; color:var(--text-muted); padding:28px;">No hay citas agendadas para hoy.</div>`;
    return;
  }
  container.innerHTML = todayAppts.map(a => buildAppointmentCardHTML(a)).join('');
}

// ==========================================
// 5. CALENDARIO Y AGENDA
// ==========================================
function changeMonth(delta) {
  state.calMonth += delta;
  if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
  if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
  renderCalendar();
}

function renderCalendar() {
  const monthNames = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  document.getElementById('calendar-month-label').textContent = `${monthNames[state.calMonth]} ${state.calYear}`;

  const firstDay = new Date(state.calYear, state.calMonth, 1).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1; // Lunes como primer día
  const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();
  const todayStr = getLocalDateStr(new Date());

  let html = '';
  for (let i = 0; i < offset; i++) html += `<div></div>`;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${state.calYear}-${String(state.calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const hasAppts = state.appointments.some(a => a.date === dateStr && a.status !== 'Cancelada');
    const dow = new Date(state.calYear, state.calMonth, d).getDay();
    const isOff = !state.config.workDays.includes(dow) || state.config.blockedDates.includes(dateStr);

    let classes = 'cal-day';
    if (dateStr === todayStr) classes += ' today';
    if (dateStr === state.selectedDate) classes += ' selected';
    if (isOff) classes += ' off-day';

    html += `
      <div class="${classes}" onclick="selectCalendarDate('${dateStr}')">
        <span>${d}</span>
        ${hasAppts ? '<div class="cal-dot"></div>' : ''}
      </div>
    `;
  }
  document.getElementById('calendar-grid').innerHTML = html;
  renderAvailableSlots();
}

function selectCalendarDate(dateStr) {
  state.selectedDate = dateStr;
  document.getElementById('ios-date-picker').value = dateStr;
  renderCalendar();
  renderAgendaList();
}

function onNativeDateChange(val) {
  if (!val) return;
  const [y, m] = val.split('-').map(Number);
  state.calYear = y;
  state.calMonth = m - 1;
  selectCalendarDate(val);
}

function renderAvailableSlots() {
  const container = document.getElementById('available-slots-list');
  const dateStr = state.selectedDate;
  const dow = new Date(dateStr + 'T12:00:00').getDay();

  if (!state.config.workDays.includes(dow) || state.config.blockedDates.includes(dateStr)) {
    container.innerHTML = `<span style="font-size:12px; color:var(--danger);">Día marcado como libre / cerrado.</span>`;
    return;
  }

  const openM = timeToMinutes(state.config.openTime);
  const closeM = timeToMinutes(state.config.closeTime);
  const brkStart = timeToMinutes(state.config.breakStart);
  const brkEnd = timeToMinutes(state.config.breakEnd);

  const dayAppts = state.appointments.filter(a => a.date === dateStr && a.status !== 'Cancelada' && a.status !== 'No asistió');
  let slots = [];

  for (let m = openM; m < closeM; m += 30) {
    const slotEnd = m + 60;
    if (slotEnd > closeM) break;
    // Verificar descanso
    if (m < brkEnd && slotEnd > brkStart) continue;
    // Verificar choque con citas
    const busy = dayAppts.some(a => m < timeToMinutes(a.end) && slotEnd > timeToMinutes(a.start));
    if (!busy) slots.push(minutesToTime(m));
  }

  if (slots.length === 0) {
    container.innerHTML = `<span style="font-size:12px; color:var(--text-muted);">Agenda completa para este día.</span>`;
    return;
  }
  container.innerHTML = slots.map(s => `<span class="slot-pill" onclick="openAppointmentModal(null, '${dateStr}', '${s}')">${s}</span>`).join('');
}

function renderAgendaList() {
  const filter = document.getElementById('agenda-status-filter').value;
  const [y, m, d] = state.selectedDate.split('-');
  document.getElementById('agenda-selected-date-title').textContent = `Citas ${d}/${m}/${y}`;

  let list = state.appointments
    .filter(a => a.date === state.selectedDate)
    .sort((a, b) => a.start.localeCompare(b.start));

  if (filter !== 'ALL') list = list.filter(a => a.status === filter);

  const container = document.getElementById('agenda-appointments-list');
  if (list.length === 0) {
    container.innerHTML = `<div class="card" style="text-align:center; color:var(--text-muted);">Sin citas registradas en esta fecha.</div>`;
    return;
  }
  container.innerHTML = list.map(a => buildAppointmentCardHTML(a)).join('');
}

function buildAppointmentCardHTML(a) {
  const price = Number(a.price) || 0;
  const deposit = Number(a.deposit) || 0;
  const balance = Math.max(0, price - deposit);
  const boss35 = price * 0.35;
  const my65 = price * 0.65;

  return `
    <div class="appt-card">
      <div class="appt-top">
        <div>
          <div class="appt-time">🕒 ${a.start} - ${a.end}</div>
          <div class="appt-client">${a.clientName}</div>
          <div class="appt-service">💅 ${a.serviceName}</div>
        </div>
        <span class="badge badge-${a.status}">${a.status}</span>
      </div>
      ${a.notes ? `<div style="font-size:12px; color:var(--text-muted); margin-top:4px;">📝 ${a.notes}</div>` : ''}
      <div class="appt-finance-strip">
        <span>Total: <strong>${formatCLP(price)}</strong></span>
        <span>Jefa 35%: <strong>${formatCLP(boss35)}</strong></span>
        <span>Tú 65%: <strong style="color:var(--success);">${formatCLP(my65)}</strong></span>
      </div>
      ${balance > 0 ? `<div style="font-size:11px; color:var(--warning); font-weight:700; margin-top:5px;">Abono: ${formatCLP(deposit)} | Saldo pendiente: ${formatCLP(balance)}</div>` : ''}
      <div class="appt-actions">
        <button class="btn-sm btn-wa" onclick="openWhatsAppModal('${a.id}')">💬 WhatsApp</button>
        ${a.status !== 'Realizada' ? `<button class="btn-sm" style="background:#F7E4E6; color:var(--accent-pink);" onclick="markAsDone('${a.id}')">✓ Realizada</button>` : ''}
        <button class="btn-sm" onclick="openAppointmentModal('${a.id}')">Editar</button>
        <button class="btn-sm btn-danger" onclick="deleteAppointment('${a.id}')">Eliminar</button>
      </div>
    </div>
  `;
}

// ==========================================
// 6. CREAR / EDITAR CITAS Y VALIDACIÓN HORARIA
// ==========================================
function openAppointmentModal(apptId = null, presetDate = null, presetStart = null) {
  const form = document.getElementById('appt-form');
  form.reset();
  document.getElementById('appt-id').value = '';

  // Poblar selector de clientas
  const clientSel = document.getElementById('appt-client-select');
  clientSel.innerHTML = `<option value="">-- Nueva clienta o escribir abajo --</option>` +
    state.clients.map(c => `<option value="${c.id}">${c.name} (${c.phone})</option>`).join('');

  // Poblar selector de servicios
  const srvSel = document.getElementById('appt-service');
  srvSel.innerHTML = state.services.map(s => `<option value="${s.id}">${s.name} (${formatCLP(s.price)})</option>`).join('');

  if (apptId) {
    const a = state.appointments.find(x => x.id === apptId);
    document.getElementById('appt-modal-title').textContent = 'Editar Cita';
    document.getElementById('appt-id').value = a.id;
    document.getElementById('appt-name').value = a.clientName;
    document.getElementById('appt-phone').value = a.phone;
    document.getElementById('appt-date').value = a.date;
    document.getElementById('appt-start').value = a.start;
    document.getElementById('appt-end').value = a.end;
    document.getElementById('appt-price').value = a.price;
    document.getElementById('appt-deposit').value = a.deposit || 0;
    document.getElementById('appt-status').value = a.status;
    document.getElementById('appt-notes').value = a.notes || '';
    const srv = state.services.find(s => s.name === a.serviceName);
    if (srv) srvSel.value = srv.id;
  } else {
    document.getElementById('appt-modal-title').textContent = 'Agendar Nueva Cita';
    document.getElementById('appt-date').value = presetDate || state.selectedDate;
    document.getElementById('appt-start').value = presetStart || state.config.openTime;
    onServiceSelectChange();
  }
  updateApptFinancePreview();
  document.getElementById('modal-appointment').classList.add('open');
}

function fillClientFromSelect(clientId) {
  if (!clientId) return;
  const c = state.clients.find(x => x.id === clientId);
  if (c) {
    document.getElementById('appt-name').value = c.name;
    document.getElementById('appt-phone').value = c.phone;
  }
}

function onServiceSelectChange() {
  const srvId = document.getElementById('appt-service').value;
  const srv = state.services.find(s => s.id === srvId);
  if (srv) {
    document.getElementById('appt-price').value = srv.price;
    recalcEndTime();
    updateApptFinancePreview();
  }
}

function recalcEndTime() {
  const startVal = document.getElementById('appt-start').value;
  const srvId = document.getElementById('appt-service').value;
  const srv = state.services.find(s => s.id === srvId);
  if (startVal && srv) {
    const endMins = timeToMinutes(startVal) + Number(srv.duration);
    document.getElementById('appt-end').value = minutesToTime(endMins);
  }
}

function updateApptFinancePreview() {
  const price = Number(document.getElementById('appt-price').value) || 0;
  const deposit = Number(document.getElementById('appt-deposit').value) || 0;
  document.getElementById('prev-balance').textContent = formatCLP(Math.max(0, price - deposit));
  document.getElementById('prev-boss').textContent = formatCLP(price * 0.35);
  document.getElementById('prev-mine').textContent = formatCLP(price * 0.65);
}

async function saveAppointment(e) {
  e.preventDefault();
  const id = document.getElementById('appt-id').value || 'appt_' + Date.now();
  const clientName = document.getElementById('appt-name').value.trim();
  const phone = cleanPhone(document.getElementById('appt-phone').value);
  const date = document.getElementById('appt-date').value;
  const start = document.getElementById('appt-start').value;
  const end = document.getElementById('appt-end').value;
  const srvId = document.getElementById('appt-service').value;
  const srv = state.services.find(s => s.id === srvId);
  const serviceName = srv ? srv.name : 'Servicio Personalizado';
  const price = Number(document.getElementById('appt-price').value) || 0;
  const deposit = Number(document.getElementById('appt-deposit').value) || 0;
  const status = document.getElementById('appt-status').value;
  const notes = document.getElementById('appt-notes').value.trim();

  if (timeToMinutes(end) <= timeToMinutes(start)) {
    alert('La hora de término debe ser posterior a la hora de inicio.');
    return;
  }

  // Validar bloqueo de día
  const dow = new Date(date + 'T12:00:00').getDay();
  if (!state.config.workDays.includes(dow) || state.config.blockedDates.includes(date)) {
    if (!confirm('⚠️ Este día está configurado como día libre o cerrado. ¿Deseas agendar de todas formas?')) return;
  }

  // Validar superposición de horarios (solo si la cita está activa)
  if (status !== 'Cancelada' && status !== 'No asistió') {
    const newS = timeToMinutes(start);
    const newE = timeToMinutes(end);
    const conflict = state.appointments.find(a =>
      a.id !== id &&
      a.date === date &&
      a.status !== 'Cancelada' &&
      a.status !== 'No asistió' &&
      newS < timeToMinutes(a.end) &&
      newE > timeToMinutes(a.start)
    );
    if (conflict) {
      alert(`⚠️ ¡Horario ocupado! Choca con la cita de ${conflict.clientName} (${conflict.start} a ${conflict.end}).`);
      return;
    }
  }

  const apptObj = { id, clientName, phone, date, start, end, serviceName, price, deposit, status, notes };
  await dbPut('appointments', apptObj);

  // Guardar o actualizar automáticamente en CRM Clientas
  let existingClient = state.clients.find(c => cleanPhone(c.phone) === phone || c.name.toLowerCase() === clientName.toLowerCase());
  if (!existingClient) {
    existingClient = {
      id: 'cli_' + Date.now(),
      name: clientName,
      phone,
      notes: ''
    };
    await dbPut('clients', existingClient);
    state.clients.push(existingClient);
  }

  const idx = state.appointments.findIndex(x => x.id === id);
  if (idx >= 0) state.appointments[idx] = apptObj;
  else state.appointments.push(apptObj);

  closeModal('modal-appointment');
  renderAll();
}

async function markAsDone(id) {
  const a = state.appointments.find(x => x.id === id);
  if (!a) return;
  a.status = 'Realizada';
  a.deposit = a.price; // Al marcar realizada se asume pagada
  await dbPut('appointments', a);
  renderAll();
}

async function deleteAppointment(id) {
  if (!confirm('¿Eliminar esta cita permanentemente?')) return;
  await dbDelete('appointments', id);
  state.appointments = state.appointments.filter(x => x.id !== id);
  renderAll();
}

// ==========================================
// 7. INTEGRACIÓN WHATSAPP (WA.ME)
// ==========================================
function openWhatsAppModal(apptId) {
  const a = state.appointments.find(x => x.id === apptId);
  if (!a) return;
  state.waCurrentAppt = a;
  setWaTemplate('confirm');
  document.getElementById('modal-whatsapp').classList.add('open');
}

function setWaTemplate(type) {
  const a = state.waCurrentAppt;
  const [y, m, d] = a.date.split('-');
  const fechaBonita = `${d}/${m}/${y}`;
  let msg = '';
  if (type === 'confirm') {
    msg = `¡Hola ${a.clientName}! 💅✨ Te confirmo tu hora en *Pinck Nails* para el día *${fechaBonita}* a las *${a.start} hrs* (${a.serviceName}). ¡Te espero! 💖`;
  } else {
    msg = `¡Hola ${a.clientName}! 🌸 Te recuerdo tu cita en *Pinck Nails* mañana *${fechaBonita}* a las *${a.start} hrs*. Por favor confírmame tu asistencia 💕`;
  }
  document.getElementById('wa-message-text').value = msg;
}

function launchWhatsApp() {
  const phone = cleanPhone(state.waCurrentAppt.phone);
  const text = encodeURIComponent(document.getElementById('wa-message-text').value);
  window.open(`https://wa.me/${phone}?text=${text}`, '_blank');
  closeModal('modal-whatsapp');
}

// ==========================================
// 8. FICHA DE CLIENTAS
// ==========================================
function renderClientsList() {
  const q = document.getElementById('client-search-input').value.toLowerCase();
  const filtered = state.clients.filter(c =>
    c.name.toLowerCase().includes(q) || c.phone.includes(q)
  );

  const container = document.getElementById('clients-list-container');
  if (filtered.length === 0) {
    container.innerHTML = `<div class="card" style="text-align:center; color:var(--text-muted);">No se encontraron clientas.</div>`;
    return;
  }

  container.innerHTML = filtered.map(c => {
    const history = state.appointments.filter(a => cleanPhone(a.phone) === cleanPhone(c.phone) && a.status === 'Realizada');
    const totalSpent = history.reduce((sum, a) => sum + Number(a.price), 0);
    const lastVisit = history.length > 0 ? history.sort((a,b) => b.date.localeCompare(a.date))[0].date : 'Sin visitas';

    return `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <strong style="font-size:16px;">${c.name}</strong>
            <div style="font-size:13px; color:var(--text-muted);">📱 +${c.phone}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:700; color:var(--accent-pink);">${formatCLP(totalSpent)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${history.length} visita(s)</div>
          </div>
        </div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:6px;">Última visita: ${lastVisit}</div>
        <div class="appt-actions">
          <button class="btn-sm btn-wa" onclick="window.open('https://wa.me/${cleanPhone(c.phone)}', '_blank')">Chat WA</button>
          <button class="btn-sm" onclick="openClientModal('${c.id}')">Ver Ficha / Editar</button>
          <button class="btn-sm btn-danger" onclick="deleteClient('${c.id}')">Eliminar</button>
        </div>
      </div>
    `;
  }).join('');
}

function openClientModal(clientId = null) {
  document.getElementById('client-form').reset();
  document.getElementById('client-id').value = '';
  const histBox = document.getElementById('client-history-box');

  if (clientId) {
    const c = state.clients.find(x => x.id === clientId);
    document.getElementById('client-modal-title').textContent = 'Ficha de Clienta';
    document.getElementById('client-id').value = c.id;
    document.getElementById('client-name').value = c.name;
    document.getElementById('client-phone').value = c.phone;
    document.getElementById('client-notes').value = c.notes || '';

    const appts = state.appointments
      .filter(a => cleanPhone(a.phone) === cleanPhone(c.phone))
      .sort((a,b) => b.date.localeCompare(a.date));

    histBox.style.display = 'block';
    document.getElementById('client-history-list').innerHTML = appts.length
      ? appts.map(a => `<div style="font-size:12px; padding:6px 0; border-bottom:1px solid var(--border-color);">${a.date} - <strong>${a.serviceName}</strong> (${a.status}) - ${formatCLP(a.price)}</div>`).join('')
      : '<div style="font-size:12px; color:var(--text-muted);">Sin historial aún.</div>';
  } else {
    document.getElementById('client-modal-title').textContent = 'Nueva Clienta';
    histBox.style.display = 'none';
  }
  document.getElementById('modal-client').classList.add('open');
}

async function saveClient(e) {
  e.preventDefault();
  const id = document.getElementById('client-id').value || 'cli_' + Date.now();
  const obj = {
    id,
    name: document.getElementById('client-name').value.trim(),
    phone: cleanPhone(document.getElementById('client-phone').value),
    notes: document.getElementById('client-notes').value.trim()
  };
  await dbPut('clients', obj);
  const idx = state.clients.findIndex(x => x.id === id);
  if (idx >= 0) state.clients[idx] = obj;
  else state.clients.push(obj);
  closeModal('modal-client');
  renderAll();
}

async function deleteClient(id) {
  if (!confirm('¿Eliminar esta clienta?')) return;
  await dbDelete('clients', id);
  state.clients = state.clients.filter(x => x.id !== id);
  renderAll();
}

// ==========================================
// 9. MIS GANANCIAS Y COMISIÓN 35%
// ==========================================
function renderFinanceView() {
  const period = document.getElementById('finance-period-select').value;
  const selectedMonth = document.getElementById('finance-month-picker').value; // YYYY-MM
  const todayStr = getLocalDateStr(new Date());

  // Calcular inicio de semana actual (Lunes)
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1);
  const mondayStr = getLocalDateStr(new Date(now.setDate(diff)));

  const filterByPeriod = (dateStr) => {
    if (period === 'today') return dateStr === todayStr;
    if (period === 'week') return dateStr >= mondayStr && dateStr <= todayStr;
    if (period === 'month') return dateStr.startsWith(selectedMonth);
    return true;
  };

  const realized = state.appointments.filter(a => a.status === 'Realizada' && filterByPeriod(a.date));
  const totalBruto = realized.reduce((s, a) => s + Number(a.price), 0);
  const boss35 = totalBruto * 0.35;
  const my65 = totalBruto * 0.65;

  const periodExpenses = state.expenses.filter(e => filterByPeriod(e.date));
  const totalExpenses = periodExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const netReal = my65 - totalExpenses;

  const pendingBalances = state.appointments
    .filter(a => a.status !== 'Cancelada' && a.status !== 'No asistió')
    .reduce((s, a) => s + Math.max(0, Number(a.price) - Number(a.deposit || 0)), 0);

  document.getElementById('fin-total-bruto').textContent = formatCLP(totalBruto);
  document.getElementById('fin-clients-count').textContent = `${realized.length} atención(es) realizada(s)`;
  document.getElementById('fin-boss-35').textContent = formatCLP(boss35);
  document.getElementById('fin-my-65').textContent = formatCLP(my65);
  document.getElementById('fin-net-real').textContent = formatCLP(netReal);
  document.getElementById('fin-expenses-sub').textContent = `Gastos: ${formatCLP(totalExpenses)}`;
  document.getElementById('fin-pending-balances').textContent = formatCLP(pendingBalances);

  const expContainer = document.getElementById('expenses-list-container');
  if (periodExpenses.length === 0) {
    expContainer.innerHTML = `<div class="card" style="text-align:center; color:var(--text-muted); font-size:13px;">No hay gastos registrados en este período.</div>`;
  } else {
    expContainer.innerHTML = periodExpenses.map(ex => `
      <div class="card" style="display:flex; justify-content:space-between; align-items:center; padding:12px 16px;">
        <div>
          <strong>${ex.desc}</strong>
          <div style="font-size:11px; color:var(--text-muted);">${ex.date}</div>
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <strong style="color:var(--danger);">-${formatCLP(ex.amount)}</strong>
          <button class="btn-sm btn-danger" style="min-width:auto; padding:4px 8px;" onclick="deleteExpense('${ex.id}')">✕</button>
        </div>
      </div>
    `).join('');
  }
}

function openExpenseModal() {
  document.getElementById('exp-date').value = getLocalDateStr(new Date());
  document.getElementById('modal-expense').classList.add('open');
}

async function saveExpense(e) {
  e.preventDefault();
  const obj = {
    id: 'exp_' + Date.now(),
    desc: document.getElementById('exp-desc').value.trim(),
    amount: Number(document.getElementById('exp-amount').value),
    date: document.getElementById('exp-date').value
  };
  await dbPut('expenses', obj);
  state.expenses.push(obj);
  e.target.reset();
  closeModal('modal-expense');
  renderFinanceView();
}

async function deleteExpense(id) {
  await dbDelete('expenses', id);
  state.expenses = state.expenses.filter(x => x.id !== id);
  renderFinanceView();
}

// ==========================================
// 10. CONFIGURACIÓN Y RESPALDO JSON
// ==========================================
function renderConfigView() {
  document.getElementById('cfg-open-time').value = state.config.openTime;
  document.getElementById('cfg-close-time').value = state.config.closeTime;
  document.getElementById('cfg-break-start').value = state.config.breakStart;
  document.getElementById('cfg-break-end').value = state.config.breakEnd;

  const daysMap = [
    { d: 1, label: 'Lun' }, { d: 2, label: 'Mar' }, { d: 3, label: 'Mié' },
    { d: 4, label: 'Jue' }, { d: 5, label: 'Vie' }, { d: 6, label: 'Sáb' }, { d: 0, label: 'Dom' }
  ];
  document.getElementById('cfg-workdays').innerHTML = daysMap.map(item => {
    const active = state.config.workDays.includes(item.d);
    return `<button type="button" class="slot-pill" style="${active ? 'background:var(--accent-pink); color:#FFF;' : ''}" onclick="toggleWorkDay(${item.d})">${item.label}</button>`;
  }).join('');

  document.getElementById('cfg-blocked-list').innerHTML = state.config.blockedDates.map(dt =>
    `<span class="slot-pill" style="background:#FCE8E6; color:var(--danger);" onclick="removeBlockedDate('${dt}')">${dt} ✕</span>`
  ).join('');

  document.getElementById('cfg-services-list').innerHTML = state.services.map(s => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid var(--border-color);">
      <div>
        <strong>${s.name}</strong>
        <div style="font-size:12px; color:var(--text-muted);">${formatCLP(s.price)} • ${s.duration} min</div>
      </div>
      <button class="btn-sm btn-danger" style="flex:0; min-width:auto;" onclick="deleteService('${s.id}')">Eliminar</button>
    </div>
  `).join('');
}

async function toggleWorkDay(dayNum) {
  if (state.config.workDays.includes(dayNum)) {
    state.config.workDays = state.config.workDays.filter(d => d !== dayNum);
  } else {
    state.config.workDays.push(dayNum);
  }
  await dbPut('config', state.config);
  renderAll();
}

async function saveScheduleConfig() {
  state.config.openTime = document.getElementById('cfg-open-time').value;
  state.config.closeTime = document.getElementById('cfg-close-time').value;
  state.config.breakStart = document.getElementById('cfg-break-start').value;
  state.config.breakEnd = document.getElementById('cfg-break-end').value;
  await dbPut('config', state.config);
  alert('✅ Horarios guardados correctamente.');
  renderAll();
}

async function addBlockedDate() {
  const dt = document.getElementById('cfg-block-date').value;
  if (!dt || state.config.blockedDates.includes(dt)) return;
  state.config.blockedDates.push(dt);
  await dbPut('config', state.config);
  renderAll();
}

async function removeBlockedDate(dt) {
  state.config.blockedDates = state.config.blockedDates.filter(d => d !== dt);
  await dbPut('config', state.config);
  renderAll();
}

function openServiceModal() {
  document.getElementById('modal-service').classList.add('open');
}

async function saveService(e) {
  e.preventDefault();
  const obj = {
    id: 'srv_' + Date.now(),
    name: document.getElementById('srv-name').value.trim(),
    price: Number(document.getElementById('srv-price').value),
    duration: Number(document.getElementById('srv-duration').value)
  };
  await dbPut('services', obj);
  state.services.push(obj);
  e.target.reset();
  closeModal('modal-service');
  renderConfigView();
}

async function deleteService(id) {
  if (state.services.length <= 1) return alert('Debe existir al menos un servicio.');
  await dbDelete('services', id);
  state.services = state.services.filter(x => x.id !== id);
  renderConfigView();
}

function exportBackup() {
  const backupData = {
    app: 'Pinck Nails',
    exportedAt: new Date().toISOString(),
    appointments: state.appointments,
    clients: state.clients,
    services: state.services,
    expenses: state.expenses,
    config: state.config
  };
  const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Respaldo_PinckNails_${getLocalDateStr(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.appointments || !data.clients) throw new Error('Archivo inválido');
      if (!confirm('⚠️ Esto reemplazará los datos actuales con los de la copia de seguridad. ¿Continuar?')) return;

      for (const item of data.appointments) await dbPut('appointments', item);
      for (const item of data.clients) await dbPut('clients', item);
      if (data.services) for (const item of data.services) await dbPut('services', item);
      if (data.expenses) for (const item of data.expenses) await dbPut('expenses', item);
      if (data.config) await dbPut('config', data.config);

      alert('✅ Copia de seguridad restaurada con éxito.');
      location.reload();
    } catch (err) {
      alert('❌ Error al leer el archivo de respaldo.');
    }
  };
  reader.readAsText(file);
}

// Iniciar aplicación
bootApp();