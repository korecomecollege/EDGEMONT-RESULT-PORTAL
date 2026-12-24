
require('dotenv').config();

const mysql = require('mysql2/promise');

const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 4000),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,

    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: true,
    dateStrings: true,

    // Secure TLS connection to TiDB Cloud
    ssl: {
        minVersion: 'TLSv1.2'
    }
});

module.exports = db;
