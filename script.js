/* ================================================================
   MABE INVOICE GENERATOR — script.js
   ================================================================ */


/* ════════════════════════════════════════════════════════════════
   INVOICE NUMBER — persisted in localStorage
   Starts from #000001. Increments by 1 on every download.
   ════════════════════════════════════════════════════════════════ */

function getInvoiceNumber() {
  return parseInt(localStorage.getItem('mabe_inv_num') || '1', 10);
}

function saveInvoiceNumber(n) {
  localStorage.setItem('mabe_inv_num', n);
}

function formatInvoiceNum(n) {
  return '#' + String(n).padStart(6, '0');
}


/*DATE HELPERS*/

function formatDateLong(date) {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
}

function formatDueDate(dateString) {
  if (!dateString) return '—';
  const d = new Date(dateString + 'T12:00:00');
  return d.toLocaleDateString('en-GB', {
    month: 'long', day: 'numeric', year: 'numeric'
  });
}


/* NUMBER FORMATTING — Nigerian locale with commas*/

function formatAmount(n) {
  return n.toLocaleString('en-NG', { minimumFractionDigits: 0 });
}


/* LINE ITEMS*/

let itemCounter = 0;

function addLineItem(desc = '', amount = '') {
  itemCounter++;
  const id = 'li_' + itemCounter;
  const list = document.getElementById('lineItemsList');

  const card = document.createElement('div');
  card.className = 'line-item';
  card.id = id;
  card.innerHTML = `
    <button class="btn-remove" data-id="${id}" title="Remove item">✕</button>
    <input
      type="text"
      placeholder="e.g. Architectural Design"
      value="${desc}"
    />
    <input
      type="number"
      placeholder="Amount (₦)"
      value="${amount}"
      min="0"
      step="1000"
    />
  `;

  /* Attach input listeners for live preview */
  card.querySelectorAll('input').forEach(input => {
    input.addEventListener('input', updatePreview);
  });

  /* Attach remove button listener */
  card.querySelector('.btn-remove').addEventListener('click', function () {
    document.getElementById(this.dataset.id)?.remove();
    updatePreview();
  });

  list.appendChild(card);
  updatePreview();
}

function removeLineItem(id) {
  document.getElementById(id)?.remove();
  updatePreview();
}




/*LIVE PREVIEW — reads all form values and updates invoice DOM */

function updatePreview() {
  /* Client name */
  const client = document.getElementById('clientName').value.trim();
  document.getElementById('invClientName').textContent = client || '—';

  /* Due date */
  const dueDateRaw = document.getElementById('dueDate').value;
  document.getElementById('invDueDate').textContent = formatDueDate(dueDateRaw);

  /* Line items + running total */
  const itemsContainer = document.getElementById('invItems');
  itemsContainer.innerHTML = '';
  let total = 0;

  document.querySelectorAll('.line-item').forEach(card => {
    const inputs  = card.querySelectorAll('input');
    const desc    = inputs[0]?.value.trim() || '';
    const amount  = parseFloat(inputs[1]?.value) || 0;
    total += amount;

    const row = document.createElement('div');
    row.className = 'inv-item';
    row.innerHTML = `
      <span class="inv-item-name">${desc || 'Item description'}</span>
      <span class="inv-item-amount">
        <span class="inv-sym">₦</span>
        <span class="inv-item-val">${formatAmount(amount)}</span>
      </span>
    `;
    itemsContainer.appendChild(row);
  });

  document.getElementById('invTotal').textContent = formatAmount(total);
}


/* ════════════════════════════════════════════════════════════════
   INVOICE NUMBER BUMP — called after each successful download
   ════════════════════════════════════════════════════════════════ */

let currentInvoiceNum; // set in init()

function bumpInvoiceNumber() {
  currentInvoiceNum += 1;
  saveInvoiceNumber(currentInvoiceNum);
  const formatted = formatInvoiceNum(currentInvoiceNum);
  document.getElementById('invoiceNumDisplay').textContent = formatted;
  document.getElementById('invNum').textContent = formatted;
}


/* ════════════════════════════════════════════════════════════════
   DOWNLOAD HELPERS — html2canvas → jsPDF / Blob
   ════════════════════════════════════════════════════════════════ */

async function captureInvoice(scale) {
  const doc = document.getElementById('invoiceDoc');

  // Clone the invoice into an off-screen wrapper that is exactly 595x842
  // so the capture is always perfectly centered and full-page
  const wrapper = document.createElement('div');
  wrapper.style.cssText = `
    position: fixed;
    top: -9999px;
    left: -9999px;
    width: 595px;
    height: 842px;
    overflow: hidden;
    background: #F8F8F8;
    display: flex;
    align-items: flex-start;
    justify-content: center;
  `;

  const clone = doc.cloneNode(true);
  clone.style.cssText = `
    width: 595px;
    min-height: 842px;
    transform: none;
    margin: 0;
    box-shadow: none;
    background: #F8F8F8;
    flex-shrink: 0;
  `;

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  const canvas = await html2canvas(wrapper, {
    scale,
    useCORS:         true,
    backgroundColor: '#F8F8F8',
    width:           595,
    height:          842,
    windowWidth:     595,
    scrollX:         0,
    scrollY:         0,
    logging:         false,
  });

  document.body.removeChild(wrapper);
  return canvas;
}

function buildFileName(ext) {
  const num    = formatInvoiceNum(currentInvoiceNum).replace('#', '');
  const client = (document.getElementById('clientName').value.trim() || 'client')
                   .replace(/\s+/g, '-')
                   .toLowerCase();
  return `MABE-Invoice-${num}-${client}.${ext}`;
}


/* ── PDF ── */
async function downloadPDF() {
  const { jsPDF } = window.jspdf;
  showLoading('Generating PDF…');

  try {
    const canvas = await captureInvoice(2);
    const imgData = canvas.toDataURL('image/png', 1.0);

    const pdf  = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pdfW = pdf.internal.pageSize.getWidth();
    const pdfH = pdf.internal.pageSize.getHeight();
    pdf.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH);
    pdf.save(buildFileName('pdf'));

    bumpInvoiceNumber();
    hideLoading();
    showToast('✓ PDF downloaded!');
  } catch (err) {
    hideLoading();
    showToast('⚠ PDF failed — check console.');
    console.error(err);
  }
}


/* ── JPG ── */
async function downloadJPG() {
  showLoading('Generating JPG…');

  try {
    const canvas   = await captureInvoice(3);
    const imgData  = canvas.toDataURL('image/jpeg', 0.97);
    const a        = document.createElement('a');
    a.href         = imgData;
    a.download     = buildFileName('jpg');
    a.click();

    bumpInvoiceNumber();
    hideLoading();
    showToast('✓ JPG downloaded!');
  } catch (err) {
    hideLoading();
    showToast('⚠ JPG failed — check console.');
    console.error(err);
  }
}


/* ════════════════════════════════════════════════════════════════
   TOAST
   ════════════════════════════════════════════════════════════════ */

let toastTimer;

function showToast(message) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);

  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);

  toastTimer = setTimeout(() => {
    el.classList.add('--out');
    setTimeout(() => el.remove(), 280);
  }, 2800);
}


/* ════════════════════════════════════════════════════════════════
   LOADING OVERLAY
   ════════════════════════════════════════════════════════════════ */

function showLoading(text = 'Processing…') {
  const el = document.createElement('div');
  el.className = 'loading-overlay';
  el.id = 'loadingOverlay';
  el.innerHTML = `
    <div class="loading-spinner"></div>
    <p class="loading-text">${text}</p>
  `;
  document.body.appendChild(el);
}

function hideLoading() {
  document.getElementById('loadingOverlay')?.remove();
}


/* ════════════════════════════════════════════════════════════════
   INIT — runs after DOM and all functions are ready
   ════════════════════════════════════════════════════════════════ */

(function init() {
  /* Invoice number */
  currentInvoiceNum = getInvoiceNumber();
  const formatted   = formatInvoiceNum(currentInvoiceNum);
  document.getElementById('invoiceNumDisplay').textContent = formatted;
  document.getElementById('invNum').textContent            = formatted;

  /* Today's date */
  const today = new Date();
  const dateStr = formatDateLong(today);
  document.getElementById('autoDateDisplay').textContent = dateStr;
  document.getElementById('invDate').textContent         = dateStr;

  /* Default first line item */
  addLineItem();

  /* Form field listeners */
  document.getElementById('clientName').addEventListener('input', updatePreview);
  document.getElementById('dueDate').addEventListener('change', updatePreview);

  /* Button listeners */
  document.getElementById('btnAddItem').addEventListener('click', () => addLineItem());
  document.getElementById('btnPreview').addEventListener('click', () => {
    updatePreview();
    showToast('✓ Preview updated');
  });
  document.getElementById('btnPDF').addEventListener('click', downloadPDF);
  document.getElementById('btnJPG').addEventListener('click', downloadJPG);
})();
