const grades=[['A1',75],['B2',70],['B3',65],['C4',60],['C5',55],['C6',50],['D7',45],['E8',40],['F9',0]];
function calculate(term,ca,exam){let cm=+term===1?60:40,em=+term===1?40:60,c=Number(ca),e=Number(exam);if(!Number.isFinite(c)||!Number.isFinite(e)||c<0||c>cm||e<0||e>em)throw Error(`CA must be 0-${cm}; exam must be 0-${em}`);let total=+(c+e).toFixed(2);return{ca:c,exam:e,total,grade:grades.find(g=>total>=g[1])[0]};}
module.exports={calculate};
