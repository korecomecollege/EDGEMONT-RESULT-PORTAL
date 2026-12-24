
const form = document.getElementById('f');
const message = document.getElementById('m');
const output = document.getElementById('out');
const actions = document.getElementById('resultActions');

let currentStudent = null;

function addText(parent, tag, text, className = '') {
  const el = document.createElement(tag);
  el.textContent = text ?? '';
  if (className) el.className = className;
  parent.appendChild(el);
  return el;
}

function buildResult(data) {
  currentStudent = data.student;
  output.replaceChildren();

  const student = data.student;
  const results = data.results;
  const sheet = document.createElement('section');

  sheet.id = 'resultSheet';
  sheet.style.cssText = `
    background:#fff;
    color:#172033;
    padding:42px;
    width:794px;
    max-width:100%;
    min-height:1123px;
    margin:20px auto;
    box-sizing:border-box;
    display:flex;
    flex-direction:column;
    font-family:Arial,sans-serif;
    border:1px solid #d5dce5;
  `;

  // School logo
  const logo = document.createElement('img');
  logo.src = '/images/korecome-logo.png';
  logo.alt = 'KORECOME logo';
  logo.style.cssText =
    'width:105px;height:105px;object-fit:contain;display:block;margin:0 auto 14px;flex-shrink:0;';
  sheet.appendChild(logo);

  addText(sheet, 'h2', 'KORECOME COMPREHENSIVE COLLEGE').style.cssText =
    'text-align:center;color:#176b3a;margin:5px 0 8px;font-size:25px;letter-spacing:.03em;';
  addText(sheet, 'p', '69, Celestial Road, General Bus Stop, LASU/ISHERI Road, Igando, Lagos State.').style.cssText =
    'text-align:center;margin:3px 0;font-size:12px;color:#334155;';
  addText(sheet, 'p', 'Email: korecomecollege@gmail.com').style.cssText =
    'text-align:center;margin:3px 0 8px;font-size:12px;color:#334155;';

  addText(sheet, 'h3', 'STUDENT ACADEMIC RESULT').style.cssText =
    'text-align:center;margin:10px 0 30px;padding:10px 0;border-top:2px solid #176b3a;border-bottom:2px solid #176b3a;font-size:19px;letter-spacing:.06em;';

  // Student information
  const details = document.createElement('div');
  details.style.cssText =
    'display:grid;grid-template-columns:1fr 1fr;gap:12px 30px;margin-bottom:30px;padding:18px 20px;background:#f7faf8;border:1px solid #d8e3dc;border-radius:8px;';

  const fullName = [
    student.surname,
    student.first_name,
    student.other_names
  ].filter(Boolean).join(' ');

  const termName = student.term_name ||
    form.elements.term_id.options[form.elements.term_id.selectedIndex].text;

  const sessionName = student.session_name ||
    form.elements.session_id.value;

  const className = [
    student.class_level,
    student.arm
  ].filter(Boolean).join(' ');

  [
    ['Student Name', fullName],
    ['Admission Number', student.admission_no],
    ['Class', className],
    ['Gender', student.gender],
    ['Department', student.department],
    ['Academic Session', sessionName],
    ['Term', termName]
  ].forEach(([label, value]) => {
    const p = document.createElement('p');
    p.style.cssText = 'margin:4px 0;font-size:13px;';

    const strong = document.createElement('strong');
    strong.textContent = label + ': ';

    p.append(strong, document.createTextNode(value || '—'));
    details.appendChild(p);
  });

  sheet.appendChild(details);

  // Subject results table
  const table = document.createElement('table');
  table.style.cssText =
    'width:100%;border-collapse:collapse;margin-bottom:28px;font-size:14px;flex-shrink:0;';

  const thead = document.createElement('thead');
  const header = document.createElement('tr');

  ['Subject', 'CA', 'Exam', 'Total', 'Grade'].forEach(label => {
    const th = addText(header, 'th', label);
    th.style.cssText =
      'background:#176b3a;color:#fff;padding:10px 7px;border:1px solid #ccc;text-align:center;';
  });

  thead.appendChild(header);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');

  results.forEach(result => {
    const row = document.createElement('tr');

    [
      result.subject_name,
      result.ca_score,
      result.exam_score,
      result.total_score,
      result.grade
    ].forEach((value, index) => {
      const td = addText(row, 'td', value);
      td.style.cssText =
        'padding:9px 7px;border:1px solid #ccc;text-align:' +
        (index === 0 ? 'left' : 'center') + ';';
    });

    tbody.appendChild(row);
  });

  table.appendChild(tbody);
  sheet.appendChild(table);

  // Overall performance summary
const registeredSubjects = Number(data.registered_subject_count || 0);
const scores = results.map(r => Number(r.total_score));
const total = scores.reduce((sum, score) => sum + score, 0);
const maximumScore = registeredSubjects * 100;
const resultsComplete =
  registeredSubjects > 0 &&
  results.length === registeredSubjects &&
  scores.every(score => Number.isFinite(score) && score >= 0 && score <= 100);
const average = resultsComplete ? total / registeredSubjects : null;
const promotionStatus = !resultsComplete
  ? 'PENDING — INCOMPLETE RESULTS'
  : average >= 50 ? 'PROMOTED' : 'NOT PROMOTED';

const summary = document.createElement('section');
summary.style.cssText =
  'margin:8px 0 22px;padding:22px;border:1px solid #d8e3dc;border-radius:10px;background:#f5f9f6;color:#172033;flex-shrink:0;';
const summaryTitle = addText(summary, 'h3', 'OVERALL PERFORMANCE');
summaryTitle.style.cssText =
  'margin:0 0 14px;text-align:left;color:#176b3a;font-size:16px;letter-spacing:.04em;';
const summaryGrid = document.createElement('div');
summaryGrid.style.cssText =
  'display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;';
[
  ['TOTAL SCORE', resultsComplete ? `${total} / ${maximumScore}` : 'Pending'],
  ['AVERAGE', resultsComplete ? `${average.toFixed(2)}%` : 'Pending'],
  ['OVERALL GRADE', resultsComplete ? (data.overall_grade || '—') : 'Pending'],
  ['SUBJECTS', `${results.length} / ${registeredSubjects}`]
].forEach(([label, value]) => {
  const item = document.createElement('div');
  item.style.cssText =
    'min-width:0;padding:12px 8px;background:#fff;border:1px solid #e1e9e3;border-radius:7px;text-align:center;';
  const heading = addText(item, 'div', label);
  heading.style.cssText = 'font-size:10px;font-weight:700;color:#64748b;letter-spacing:.04em;';
  const result = addText(item, 'div', value);
  result.style.cssText = 'font-size:17px;font-weight:700;margin-top:5px;color:#172033;overflow-wrap:anywhere;';
  summaryGrid.appendChild(item);
});
summary.appendChild(summaryGrid);
const status = addText(summary, 'p', `PROMOTION STATUS: ${promotionStatus}`);
status.style.cssText =
  'margin:14px 0 0;padding-top:10px;border-top:1px solid #d8e3dc;text-align:center;font-size:12px;font-weight:700;color:#334155;';
sheet.appendChild(summary);

// Comments are shown independently of result completeness.
const comments = document.createElement('section');
comments.style.cssText =
  'display:grid;grid-template-columns:1fr;gap:16px;margin:18px 0 12px;flex-shrink:0;';
[
  ["CLASS TEACHER'S COMMENT", data.class_teacher_comment || 'No class teacher comment has been added.'],
  ["PRINCIPAL'S COMMENT", data.principal_comment || 'Pending completion of all registered subject results.']
].forEach(([label, value]) => {
  const card = document.createElement('div');
  card.style.cssText =
    'padding:14px 16px;border:1px solid #d8e3dc;border-left:4px solid #176b3a;border-radius:7px;background:#fff;';
  const heading = addText(card, 'h3', label);
  heading.style.cssText =
    'margin:0 0 7px;color:#176b3a;font-size:12px;letter-spacing:.04em;';
  const comment = addText(card, 'p', value);
  comment.style.cssText =
    'margin:0;color:#263548;font-size:13px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;';
  comments.appendChild(card);
});
sheet.appendChild(comments);
  addText(
    sheet,
    'p',
    'This result was retrieved from the KORECOME Comprehensive College result portal.',
    'result-footer'
  ).style.cssText =
    'text-align:center;font-size:11px;color:#666;margin-top:auto;padding-top:30px;';

  output.appendChild(sheet);
  actions.style.display = 'flex';
}

// Check student result
form.onsubmit = async event => {
  event.preventDefault();

  message.textContent = 'Checking result...';
  actions.style.display = 'none';
  output.replaceChildren();

  try {
    const data = await API.req('/api/public/result-check', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });

    if (!data.student || !Array.isArray(data.results)) {
      throw new Error('The server returned an incomplete result.');
    }

    buildResult(data);
    message.textContent = 'Published result loaded successfully.';

  } catch (error) {
    currentStudent = null;
    message.textContent = error.message;
  }
};

// Prepare result image
async function captureResult() {
  const sheet = document.getElementById('resultSheet');

  if (!sheet) {
    throw new Error('Check a result before downloading.');
  }

  if (!window.html2canvas) {
    throw new Error('Download library did not load. Check your internet connection and refresh.');
  }

  // Render the complete result, then place it on an exact A4 portrait canvas.
  // 2480 × 3508 px corresponds to A4 at approximately 300 DPI.
  const rendered = await html2canvas(sheet, {
    scale: 3,
    backgroundColor: '#ffffff',
    useCORS: true,
    windowWidth: Math.max(document.documentElement.clientWidth, sheet.scrollWidth)
  });

  const a4 = document.createElement('canvas');
  a4.width = 2480;
  a4.height = 3508;

  const context = a4.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, a4.width, a4.height);

  const margin = 140;
  const availableWidth = a4.width - margin * 2;
  const availableHeight = a4.height - margin * 2;
  const fitScale = Math.min(
    availableWidth / rendered.width,
    availableHeight / rendered.height
  );
  const drawWidth = rendered.width * fitScale;
  const drawHeight = rendered.height * fitScale;
  const offsetX = (a4.width - drawWidth) / 2;
  const offsetY = (a4.height - drawHeight) / 2;

  context.drawImage(rendered, offsetX, offsetY, drawWidth, drawHeight);
  return a4;
}

// Download PNG
document.getElementById('downloadPNG').onclick = async () => {
  try {
    message.textContent = 'Preparing PNG...';

    const canvas = await captureResult();
    const link = document.createElement('a');

    link.download = `KORECOME-Result-${currentStudent.admission_no}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();

    message.textContent = 'PNG download ready.';

  } catch (error) {
    message.textContent = error.message;
  }
};

// Download PDF
document.getElementById('downloadPDF').onclick = async () => {
  try {
    message.textContent = 'Preparing PDF...';

    if (!window.jspdf) {
      throw new Error('PDF library did not load. Check your internet connection and refresh.');
    }

    const canvas = await captureResult();
    const image = canvas.toDataURL('image/png');

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');

    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 10;
    const width = pageWidth - margin * 2;
    const height = canvas.height * width / canvas.width;

    pdf.addImage(image, 'PNG', margin, margin, width, height);

    pdf.save(`KORECOME-Result-${currentStudent.admission_no}.pdf`);

    message.textContent = 'PDF download ready.';

  } catch (error) {
    message.textContent = error.message;
  }
};
