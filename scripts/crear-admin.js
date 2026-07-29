// ============================================
// YJ Repair Manager - Crear usuario Administrador inicial
// Uso: node scripts/crear-admin.js
// ============================================
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../api/db');

// >>>>> CAMBIA ESTOS 3 DATOS ANTES DE EJECUTAR <<<<<
const NOMBRE = 'Administrador';
const CORREO = 'admin@yjrepair.com';
const CONTRASENA = 'Admin123456'; // cámbiala apenas ingreses por primera vez

async function crearAdmin() {
  try {
    const [existentes] = await pool.query('SELECT id FROM usuarios WHERE correo = ?', [CORREO]);
    if (existentes.length > 0) {
      console.log('⚠️  Ya existe un usuario con ese correo. No se creó ninguno nuevo.');
      process.exit();
    }

    const hash = await bcrypt.hash(CONTRASENA, 10);

    await pool.query(
      'INSERT INTO usuarios (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
      [NOMBRE, CORREO, hash, 'administrador']
    );

    console.log('✅ Usuario administrador creado correctamente:');
    console.log(`   Correo:      ${CORREO}`);
    console.log(`   Contraseña:  ${CONTRASENA}`);
  } catch (error) {
    console.error('❌ Error al crear el usuario:', error.message);
  } finally {
    process.exit();
  }
}

crearAdmin();
