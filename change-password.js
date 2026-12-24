const bcrypt = require('bcryptjs');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

rl.question('Enter your new password: ', async (password) => {
  if (password.length < 10) {
    console.log('Use at least 10 characters.');
    rl.close();
    return;
  }

  const hash = await bcrypt.hash(password, 12);
  console.log('\nYour password hash:\n' + hash);
  rl.close();
});