/**
 * Reset script — clears local_users so the user can sign up fresh.
 * Run: node server/reset_local_users.js
 */
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'data', 'local.db'));

const users = db.prepare('SELECT id, email, role FROM local_users').all();
console.log('\nExisting users:');
users.forEach(u => console.log(` - ${u.email} (${u.role})`));

db.prepare('DELETE FROM local_users').run();
console.log('\n✅ All local users cleared. You can now sign up fresh at http://localhost:3000/register');
db.close();
