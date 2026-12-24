const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const schema = fs.readFileSync(path.join(root, 'database/schema.sql'), 'utf8');

test('Edgemont schema uses its own database and all six class levels', () => {
  assert.match(schema, /CREATE DATABASE IF NOT EXISTS edgemont_results/);
  assert.match(schema, /USE edgemont_results/);
  for (const level of ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3']) {
    assert.ok(schema.includes(level), level + ' must exist in the schema');
  }
  assert.doesNotMatch(schema, /arm\\s+ENUM/i);
  assert.doesNotMatch(schema, /korecome/i);
});

test('JSS and SS class allocations have explicit non-null scope keys', () => {
  assert.ok(schema.includes('CREATE TABLE class_subjects('));
  assert.ok(schema.includes('CREATE TABLE class_teacher_assignments('));
  assert.ok(schema.includes('scope_key VARCHAR(20) NOT NULL'));
  const classSubjects = schema.split('CREATE TABLE class_subjects(')[1].split(') ENGINE=InnoDB')[0];
  const classTeachers = schema.split('CREATE TABLE class_teacher_assignments(')[1].split(') ENGINE=InnoDB')[0];
  assert.ok(classSubjects.includes('scope_key VARCHAR(20) NOT NULL'));
  assert.ok(classTeachers.includes('scope_key VARCHAR(20) NOT NULL'));
});

test('admin controller exposes Edgemont class allocation workflows', () => {
  const admin = require('../controllers/admin');
  for (const name of ['addStudent', 'updateStudent', 'classSubjects', 'saveClassSubjects', 'classTeachers', 'saveClassTeacher']) {
    assert.equal(typeof admin[name], 'function', name + ' controller must be available');
  }
});

test('teacher controller exposes score and class-teacher workflows', () => {
  const teacher = require('../controllers/teacher');
  for (const name of ['assignments', 'sheet', 'save', 'submit', 'classTeacherClasses', 'classTeacherStudents', 'saveClassTeacherComment']) {
    assert.equal(typeof teacher[name], 'function', name + ' controller must be available');
  }
});

test('Express application can be loaded for local and Vercel hosting', () => {
  const app = require('../app');
  assert.equal(typeof app, 'function');
});
