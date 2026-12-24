const thresholds = [['A1',75],['B2',70],['B3',65],['C4',60],['C5',55],['C6',50],['D7',45],['E8',40],['F9',0]];

const principalComments = [
  { minimum: 75, comment: 'An outstanding performance. Keep up the excellent work.' },
  { minimum: 65, comment: 'A commendable result. Keep up the good work.' },
  { minimum: 50, comment: 'An average performance. You need to work harder next term.' },
  { minimum: 40, comment: 'Weak performance. More effort and extra lessons are needed.' },
  { minimum: 0, comment: 'Poor performance. Serious improvement is needed next term.' }
];

function fromAverage(value) {
  const average = Number(value);
  if (!Number.isFinite(average) || average < 0 || average > 100) {
    return { grade: null, comment: null };
  }

  const grade = thresholds.find(([, minimum]) => average >= minimum)[0];
  const comment = principalComments.find(({ minimum }) => average >= minimum).comment;
  return { grade, comment };
}

module.exports = { fromAverage };
