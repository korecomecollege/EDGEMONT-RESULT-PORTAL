require('dotenv').config();

const db = require('../config/db');
const bcrypt = require('bcryptjs');
const readline = require('readline');

async function getCredentials() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (username || password) {
    if (!username || !password) {
      throw new Error('Both ADMIN_USERNAME and ADMIN_PASSWORD must be provided.');
    }
    return { username, password };
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

  try {
    return {
      username: (await ask('Admin username: ')).trim(),
      password: await ask('Admin password (12+ characters): ')
    };
  } finally {
    rl.close();
  }
}

(async () => {
  try {
    const requiredDbVars = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
    const missing = requiredDbVars.filter((key) => !process.env[key]);
    if (missing.length) {
      throw new Error('Missing required database environment variables: ' + missing.join(', '));
    }

    const { username, password } = await getCredentials();
    if (!username || password.length < 12) {
      throw new Error('Username is required and password must be at least 12 characters.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await db.query(
      'INSERT INTO users(username,password_hash,role,status) VALUES(?,?,?,?)',
      [username, passwordHash, 'Admin', 'Active']
    );

    console.log('First administrator account created successfully.');
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      console.error('That username already exists. No account was changed.');
    } else {
      console.error('Administrator creation failed:', error.message);
    }
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();
