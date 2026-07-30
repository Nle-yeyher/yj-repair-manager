// ============================================
// YJ Repair Manager - API Principal (Express)
// ============================================
require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const pool = require('./db');
const { generarOrdenPDF, generarFacturaPDF } = require('./pdf');
const { enviarCorreo } = require('./email');

const app = express();
const JWT_SECRET = process.env.JWT_SECRET;

app.use(express.json());
app.use(cookieParser());
app.use(cors({ origin: true, credentials: true }));

// Sirve los archivos estáticos SOLO cuando corremos en local
// (en Vercel, vercel.json ya se encarga de servir /public directamente)
app.use(express.static(path.join(__dirname, '..', 'public')));

// ============================================
// MIDDLEWARES DE AUTENTICACIÓN (los usarán todos los módulos futuros)
// ============================================
function verificarSesion(req, res, next) {
  const token = req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: 'No has iniciado sesión' });
  }
  try {
    req.usuario = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Tu sesión expiró, ingresa de nuevo' });
  }
}

function soloAdministrador(req, res, next) {
  if (req.usuario.rol !== 'administrador') {
    return res.status(403).json({ error: 'No tienes permisos para esta acción' });
  }
  next();
}

// El Administrador supervisa pero no ejecuta el trabajo operativo:
// no crea reparaciones, no agrega servicios ni registra pagos.
// Eso es tarea exclusiva del Empleado.
function soloEmpleado(req, res, next) {
  if (req.usuario.rol !== 'empleado') {
    return res.status(403).json({ error: 'Esta acción solo puede realizarla un empleado' });
  }
  next();
}

// ============================================
// RUTA: Iniciar sesión
// ============================================
app.post('/api/login', async (req, res) => {
  const { correo, contrasena } = req.body;

  if (!correo || !contrasena) {
    return res.status(400).json({ error: 'Correo y contraseña son obligatorios' });
  }

  try {
    const [filas] = await pool.query(
      'SELECT * FROM usuarios WHERE correo = ? AND activo = 1',
      [correo]
    );

    if (filas.length === 0) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    }

    const usuario = filas[0];
    const coincide = await bcrypt.compare(contrasena, usuario.contrasena);

    if (!coincide) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    }

    const token = jwt.sign(
      { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 8 * 60 * 60 * 1000, // 8 horas
    });

    // Registra el acceso para que el administrador pueda ver quién entró y cuándo
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim();
    pool.query('INSERT INTO accesos (usuario_id, ip) VALUES (?, ?)', [usuario.id, ip || null])
      .catch((e) => console.error('No se pudo registrar el acceso:', e));

    res.json({
      mensaje: 'Sesión iniciada correctamente',
      usuario: { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol },
    });
  } catch (error) {
    console.error('Error en /api/login:', error);
    res.status(500).json({ error: 'Error del servidor, intenta de nuevo' });
  }
});

// ============================================
// RUTA: Obtener la sesión actual (para saber quién está logueado)
// ============================================
app.get('/api/sesion', verificarSesion, (req, res) => {
  res.json({ usuario: req.usuario });
});

// ============================================
// RUTA: Cerrar sesión
// ============================================
app.post('/api/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ mensaje: 'Sesión cerrada correctamente' });
});

// ============================================
// USUARIOS / EMPLEADOS (solo administrador)
// El administrador crea empleados y puede suspenderlos o
// reactivarlos. Un usuario suspendido no puede iniciar sesión.
// ============================================
app.get('/api/usuarios', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT id, nombre, correo, rol, activo, fecha_creacion FROM usuarios ORDER BY fecha_creacion DESC`
    );
    res.json(filas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.post('/api/usuarios', verificarSesion, soloAdministrador, async (req, res) => {
  const { nombre, correo, contrasena, rol } = req.body;
  if (!nombre || !correo || !contrasena) {
    return res.status(400).json({ error: 'Nombre, correo y contraseña son obligatorios' });
  }
  if (contrasena.length < 6) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
  }
  try {
    const hash = await bcrypt.hash(contrasena, 10);
    const [resultado] = await pool.query(
      `INSERT INTO usuarios (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)`,
      [nombre, correo, hash, rol === 'administrador' ? 'administrador' : 'empleado']
    );
    res.status(201).json({ id: resultado.insertId, mensaje: 'Empleado creado correctamente' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un usuario con ese correo' });
    }
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Suspender o reactivar un empleado (no permite que el admin se suspenda a sí mismo)
app.put('/api/usuarios/:id/estado', verificarSesion, soloAdministrador, async (req, res) => {
  const { activo } = req.body;
  if (Number(req.params.id) === req.usuario.id) {
    return res.status(400).json({ error: 'No puedes suspender tu propia cuenta' });
  }
  try {
    await pool.query('UPDATE usuarios SET activo = ? WHERE id = ?', [activo ? 1 : 0, req.params.id]);
    res.json({ mensaje: activo ? 'Empleado reactivado' : 'Empleado suspendido' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// ============================================
// ACCESOS (solo administrador)
// Historial de inicios de sesión: quién entró y cuándo.
// ============================================
app.get('/api/accesos', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT a.id, a.fecha_acceso, a.ip, u.nombre AS usuario_nombre, u.rol AS usuario_rol
       FROM accesos a JOIN usuarios u ON u.id = a.usuario_id
       ORDER BY a.fecha_acceso DESC LIMIT 200`
    );
    res.json(filas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// ============================================
// RUTA: Estadísticas del Dashboard
// ============================================
app.get('/api/dashboard/estadisticas', verificarSesion, async (req, res) => {
  try {
    const [[{ enReparacion }]] = await pool.query(
      `SELECT COUNT(*) AS enReparacion FROM reparaciones
       WHERE estado IN ('Recibido', 'En diagnóstico', 'En reparación', 'Esperando aprobación')`
    );

    const [[{ entregadosMes }]] = await pool.query(
      `SELECT COUNT(*) AS entregadosMes FROM reparaciones
       WHERE estado = 'Entregado'
       AND MONTH(fecha_entrega) = MONTH(CURDATE())
       AND YEAR(fecha_entrega) = YEAR(CURDATE())`
    );

    const [[{ dineroMes }]] = await pool.query(
      `SELECT COALESCE(SUM(monto), 0) AS dineroMes FROM pagos
       WHERE MONTH(fecha_pago) = MONTH(CURDATE())
       AND YEAR(fecha_pago) = YEAR(CURDATE())`
    );

    const [serviciosMasVendidos] = await pool.query(
      `SELECT nombre_servicio AS nombre, SUM(cantidad) AS cantidad
       FROM detalle_reparacion
       GROUP BY nombre_servicio
       ORDER BY cantidad DESC
       LIMIT 5`
    );

    res.json({
      enReparacion,
      entregadosMes,
      dineroMes,
      serviciosMasVendidos,
    });
  } catch (error) {
    console.error('Error en /api/dashboard/estadisticas:', error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// ============================================
// CLIENTES
// ============================================
app.get('/api/clientes', verificarSesion, async (req, res) => {
  try {
    const buscar = req.query.buscar ? `%${req.query.buscar}%` : '%';
    const [filas] = await pool.query(
      `SELECT * FROM clientes WHERE nombre LIKE ? OR cedula LIKE ? ORDER BY fecha_registro DESC`,
      [buscar, buscar]
    );
    res.json(filas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.get('/api/clientes/:id', verificarSesion, async (req, res) => {
  try {
    const [[cliente]] = await pool.query('SELECT * FROM clientes WHERE id = ?', [req.params.id]);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });

    const [historial] = await pool.query(
      `SELECT id, numero_orden, tipo_equipo, marca, modelo, estado, fecha_ingreso, total, saldo
       FROM reparaciones WHERE cliente_id = ? ORDER BY fecha_ingreso DESC`,
      [req.params.id]
    );

    res.json({ cliente, historial });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.post('/api/clientes', verificarSesion, async (req, res) => {
  const { nombre, cedula, telefono, whatsapp, correo, direccion } = req.body;
  if (!nombre || !cedula) {
    return res.status(400).json({ error: 'Nombre y cédula son obligatorios' });
  }
  try {
    const [resultado] = await pool.query(
      `INSERT INTO clientes (nombre, cedula, telefono, whatsapp, correo, direccion)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [nombre, cedula, telefono || null, whatsapp || null, correo || null, direccion || null]
    );
    res.status(201).json({ id: resultado.insertId, mensaje: 'Cliente creado correctamente' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un cliente con esa cédula' });
    }
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.put('/api/clientes/:id', verificarSesion, async (req, res) => {
  const { nombre, cedula, telefono, whatsapp, correo, direccion } = req.body;
  try {
    await pool.query(
      `UPDATE clientes SET nombre=?, cedula=?, telefono=?, whatsapp=?, correo=?, direccion=? WHERE id=?`,
      [nombre, cedula, telefono || null, whatsapp || null, correo || null, direccion || null, req.params.id]
    );
    res.json({ mensaje: 'Cliente actualizado correctamente' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.delete('/api/clientes/:id', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    await pool.query('DELETE FROM clientes WHERE id = ?', [req.params.id]);
    res.json({ mensaje: 'Cliente eliminado correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'No se pudo eliminar: el cliente tiene reparaciones asociadas' });
  }
});

// ============================================
// CATÁLOGO DE SERVICIOS
// ============================================
app.get('/api/servicios', verificarSesion, async (req, res) => {
  try {
    const [filas] = await pool.query('SELECT * FROM servicios ORDER BY categoria, nombre');
    res.json(filas);
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.post('/api/servicios', verificarSesion, soloAdministrador, async (req, res) => {
  const { nombre, categoria, precio, estado } = req.body;
  if (!nombre || !categoria || precio == null) {
    return res.status(400).json({ error: 'Nombre, categoría y precio son obligatorios' });
  }
  try {
    const [resultado] = await pool.query(
      `INSERT INTO servicios (nombre, categoria, precio, estado) VALUES (?, ?, ?, ?)`,
      [nombre, categoria, precio, estado || 'activo']
    );
    res.status(201).json({ id: resultado.insertId, mensaje: 'Servicio creado correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.put('/api/servicios/:id', verificarSesion, soloAdministrador, async (req, res) => {
  const { nombre, categoria, precio, estado } = req.body;
  try {
    await pool.query(
      `UPDATE servicios SET nombre=?, categoria=?, precio=?, estado=? WHERE id=?`,
      [nombre, categoria, precio, estado, req.params.id]
    );
    res.json({ mensaje: 'Servicio actualizado correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.delete('/api/servicios/:id', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    await pool.query('DELETE FROM servicios WHERE id = ?', [req.params.id]);
    res.json({ mensaje: 'Servicio eliminado correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'No se pudo eliminar: el servicio está usado en reparaciones existentes' });
  }
});

// ============================================
// REPARACIONES
// ============================================
app.get('/api/reparaciones', verificarSesion, async (req, res) => {
  try {
    const { estado, buscar, fecha_desde, fecha_hasta, tipo_equipo, usuario_id, saldo } = req.query;
    let condiciones = [];
    let valores = [];

    if (estado) {
      condiciones.push('r.estado = ?');
      valores.push(estado);
    }
    if (buscar) {
      condiciones.push('(r.numero_orden LIKE ? OR c.nombre LIKE ? OR c.cedula LIKE ?)');
      valores.push(`%${buscar}%`, `%${buscar}%`, `%${buscar}%`);
    }
    if (fecha_desde) {
      condiciones.push('DATE(r.fecha_ingreso) >= ?');
      valores.push(fecha_desde);
    }
    if (fecha_hasta) {
      condiciones.push('DATE(r.fecha_ingreso) <= ?');
      valores.push(fecha_hasta);
    }
    if (tipo_equipo) {
      condiciones.push('r.tipo_equipo LIKE ?');
      valores.push(`%${tipo_equipo}%`);
    }
    if (usuario_id) {
      condiciones.push('r.usuario_id = ?');
      valores.push(usuario_id);
    }
    if (saldo === 'pendiente') {
      condiciones.push('r.saldo > 0');
    } else if (saldo === 'pagado') {
      condiciones.push('r.saldo <= 0 AND r.total > 0');
    }

    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

    const [filas] = await pool.query(
      `SELECT r.*, c.nombre AS cliente_nombre, c.cedula AS cliente_cedula, u.nombre AS atendido_por
       FROM reparaciones r
       JOIN clientes c ON c.id = r.cliente_id
       JOIN usuarios u ON u.id = r.usuario_id
       ${where}
       ORDER BY r.fecha_ingreso DESC`,
      valores
    );
    res.json(filas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.get('/api/reparaciones/:id', verificarSesion, async (req, res) => {
  try {
    const [[reparacion]] = await pool.query(
      `SELECT r.*, c.nombre AS cliente_nombre, c.cedula AS cliente_cedula,
              c.telefono AS cliente_telefono, c.direccion AS cliente_direccion,
              u.nombre AS atendido_por
       FROM reparaciones r
       JOIN clientes c ON c.id = r.cliente_id
       JOIN usuarios u ON u.id = r.usuario_id
       WHERE r.id = ?`,
      [req.params.id]
    );
    if (!reparacion) return res.status(404).json({ error: 'Reparación no encontrada' });

    const [detalle] = await pool.query('SELECT * FROM detalle_reparacion WHERE reparacion_id = ?', [req.params.id]);
    const [pagos] = await pool.query('SELECT * FROM pagos WHERE reparacion_id = ? ORDER BY fecha_pago', [req.params.id]);

    res.json({ reparacion, detalle, pagos });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.post('/api/reparaciones', verificarSesion, soloEmpleado, async (req, res) => {
  const {
    cliente_id, tipo_equipo, marca, modelo, serial, accesorios, observaciones,
    // Datos de cliente en línea: si no se manda cliente_id, se busca por cédula
    // y si no existe, se crea automáticamente con estos datos.
    cliente_nombre, cliente_cedula, cliente_telefono, cliente_whatsapp, cliente_correo, cliente_direccion,
  } = req.body;

  if (!tipo_equipo) {
    return res.status(400).json({ error: 'El tipo de equipo es obligatorio' });
  }
  if (!cliente_id && !cliente_cedula) {
    return res.status(400).json({ error: 'Debes indicar el cliente (selecciónalo o registra su cédula)' });
  }

  try {
    let clienteIdFinal = cliente_id || null;

    if (!clienteIdFinal) {
      if (!cliente_nombre) {
        return res.status(400).json({ error: 'El nombre del cliente es obligatorio' });
      }
      const [[existente]] = await pool.query('SELECT id FROM clientes WHERE cedula = ?', [cliente_cedula]);
      if (existente) {
        clienteIdFinal = existente.id;
        // Actualiza datos de contacto por si cambiaron
        await pool.query(
          `UPDATE clientes SET nombre=?, telefono=?, whatsapp=?, correo=?, direccion=? WHERE id=?`,
          [cliente_nombre, cliente_telefono || null, cliente_whatsapp || null, cliente_correo || null, cliente_direccion || null, clienteIdFinal]
        );
      } else {
        const [nuevoCliente] = await pool.query(
          `INSERT INTO clientes (nombre, cedula, telefono, whatsapp, correo, direccion)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [cliente_nombre, cliente_cedula, cliente_telefono || null, cliente_whatsapp || null, cliente_correo || null, cliente_direccion || null]
        );
        clienteIdFinal = nuevoCliente.insertId;
      }
    }

    const numeroTemporal = `TEMP-${Date.now()}`;
    const [resultado] = await pool.query(
      `INSERT INTO reparaciones (numero_orden, cliente_id, usuario_id, tipo_equipo, marca, modelo, serial, accesorios, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [numeroTemporal, clienteIdFinal, req.usuario.id, tipo_equipo, marca || null, modelo || null, serial || null, accesorios || null, observaciones || null]
    );

    const numeroOrden = `OR-${String(resultado.insertId).padStart(4, '0')}`;
    await pool.query('UPDATE reparaciones SET numero_orden = ? WHERE id = ?', [numeroOrden, resultado.insertId]);

    res.status(201).json({ id: resultado.insertId, numero_orden: numeroOrden, cliente_id: clienteIdFinal, mensaje: 'Reparación creada correctamente' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un cliente con esa cédula pero con otro nombre registrado. Revisa el módulo de Clientes.' });
    }
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Envía un correo al cliente cuando su reparación pasa a Reparado o Entregado.
// Si el cliente no tiene correo registrado, simplemente no se envía nada (no es un error).
async function notificarClienteCorreo(reparacionId, estado) {
  const [[info]] = await pool.query(
    `SELECT r.numero_orden, r.tipo_equipo, r.marca, r.modelo,
            c.nombre AS cliente_nombre, c.correo AS cliente_correo
     FROM reparaciones r JOIN clientes c ON c.id = r.cliente_id
     WHERE r.id = ?`,
    [reparacionId]
  );
  if (!info || !info.cliente_correo) return;

  const [[negocio]] = await pool.query('SELECT nombre_negocio, telefono, direccion FROM configuracion WHERE id = 1');
  const nombreNegocio = negocio?.nombre_negocio || 'YJ Repair Manager';
  const equipo = `${info.tipo_equipo}${info.marca ? ' ' + info.marca : ''}${info.modelo ? ' ' + info.modelo : ''}`;
  const situacion = estado === 'Entregado' ? 'fue entregado' : 'ya está listo para recoger';

  const asunto = `Tu equipo ${situacion} — Orden ${info.numero_orden}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #1F2937;">
      <h2 style="color: #1E3A8A; margin-bottom: 4px;">${nombreNegocio}</h2>
      <p>Hola ${info.cliente_nombre},</p>
      <p>Tu equipo <strong>${equipo}</strong> (orden <strong>${info.numero_orden}</strong>) ${situacion}.</p>
      ${estado === 'Reparado' ? '<p>Puedes pasar a recogerlo cuando quieras.</p>' : '<p>¡Gracias por confiar en nosotros!</p>'}
      ${negocio?.direccion || negocio?.telefono ? `
        <p style="color:#6B7280; font-size:13px; margin-top:20px; border-top:1px solid #E5E7EB; padding-top:10px;">
          ${negocio?.direccion || ''}${negocio?.direccion && negocio?.telefono ? ' · ' : ''}${negocio?.telefono ? 'Tel: ' + negocio.telefono : ''}
        </p>` : ''}
    </div>
  `;

  await enviarCorreo({ destinatario: info.cliente_correo, asunto, html });
}

app.put('/api/reparaciones/:id', verificarSesion, async (req, res) => {
  const { tipo_equipo, marca, modelo, serial, accesorios, estado, observaciones, fecha_entrega } = req.body;

  // Actualización parcial: solo se tocan los campos que realmente llegaron
  // en la petición, para no borrar datos existentes (ej: al solo cambiar el estado).
  const campos = [];
  const valores = [];
  const agregarCampo = (columna, valor) => {
    if (valor !== undefined) {
      campos.push(`${columna} = ?`);
      valores.push(valor === '' ? null : valor);
    }
  };

  agregarCampo('tipo_equipo', tipo_equipo);
  agregarCampo('marca', marca);
  agregarCampo('modelo', modelo);
  agregarCampo('serial', serial);
  agregarCampo('accesorios', accesorios);
  agregarCampo('estado', estado);
  agregarCampo('observaciones', observaciones);
  agregarCampo('fecha_entrega', fecha_entrega);

  if (campos.length === 0) {
    return res.status(400).json({ error: 'No se enviaron campos para actualizar' });
  }

  try {
    valores.push(req.params.id);
    await pool.query(`UPDATE reparaciones SET ${campos.join(', ')} WHERE id = ?`, valores);

    // Si el estado quedó en Reparado o Entregado, se notifica al cliente por correo.
    // No se espera la respuesta del correo para no demorar la actualización del estado;
    // si falla el envío, solo queda registrado en los logs del servidor.
    if (estado === 'Reparado' || estado === 'Entregado') {
      notificarClienteCorreo(req.params.id, estado).catch((err) => {
        console.error('No se pudo enviar la notificación por correo:', err.message);
      });
    }

    res.json({ mensaje: 'Reparación actualizada correctamente' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.delete('/api/reparaciones/:id', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    await pool.query('DELETE FROM reparaciones WHERE id = ?', [req.params.id]);
    res.json({ mensaje: 'Reparación eliminada correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Recalcula subtotal, total y saldo de una reparación (uso interno)
async function recalcularTotales(reparacionId) {
  const [[{ subtotal }]] = await pool.query(
    `SELECT COALESCE(SUM(precio_cobrado * cantidad), 0) AS subtotal
     FROM detalle_reparacion WHERE reparacion_id = ?`,
    [reparacionId]
  );
  const [[{ totalAbonado }]] = await pool.query(
    `SELECT COALESCE(SUM(monto), 0) AS totalAbonado FROM pagos WHERE reparacion_id = ?`,
    [reparacionId]
  );
  const total = subtotal;
  const saldo = total - totalAbonado;

  await pool.query(
    `UPDATE reparaciones SET subtotal=?, total=?, abono=?, saldo=? WHERE id=?`,
    [subtotal, total, totalAbonado, saldo, reparacionId]
  );
}

// Agregar un servicio del catálogo a una reparación (precio queda congelado)
app.post('/api/reparaciones/:id/servicios', verificarSesion, soloEmpleado, async (req, res) => {
  const { servicio_id, cantidad } = req.body;
  if (!servicio_id) return res.status(400).json({ error: 'Debes seleccionar un servicio' });

  try {
    const [[servicio]] = await pool.query('SELECT * FROM servicios WHERE id = ?', [servicio_id]);
    if (!servicio) return res.status(404).json({ error: 'Servicio no encontrado' });

    await pool.query(
      `INSERT INTO detalle_reparacion (reparacion_id, servicio_id, nombre_servicio, precio_cobrado, cantidad)
       VALUES (?, ?, ?, ?, ?)`,
      [req.params.id, servicio.id, servicio.nombre, servicio.precio, cantidad || 1]
    );

    await recalcularTotales(req.params.id);
    res.status(201).json({ mensaje: 'Servicio agregado a la reparación' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Agregar VARIOS servicios de una vez (checklist: limpieza, instalación de programas, etc.)
app.post('/api/reparaciones/:id/servicios/lote', verificarSesion, soloEmpleado, async (req, res) => {
  const { servicios } = req.body; // [{ servicio_id, cantidad }, ...]
  if (!Array.isArray(servicios) || servicios.length === 0) {
    return res.status(400).json({ error: 'Selecciona al menos un servicio' });
  }

  try {
    for (const item of servicios) {
      const [[servicio]] = await pool.query('SELECT * FROM servicios WHERE id = ?', [item.servicio_id]);
      if (!servicio) continue; // ignora ids inválidos en lugar de romper todo el lote
      await pool.query(
        `INSERT INTO detalle_reparacion (reparacion_id, servicio_id, nombre_servicio, precio_cobrado, cantidad)
         VALUES (?, ?, ?, ?, ?)`,
        [req.params.id, servicio.id, servicio.nombre, servicio.precio, item.cantidad || 1]
      );
    }

    await recalcularTotales(req.params.id);
    res.status(201).json({ mensaje: 'Servicios agregados a la reparación' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.delete('/api/reparaciones/:id/servicios/:detalleId', verificarSesion, soloEmpleado, async (req, res) => {
  try {
    await pool.query('DELETE FROM detalle_reparacion WHERE id = ? AND reparacion_id = ?', [req.params.detalleId, req.params.id]);
    await recalcularTotales(req.params.id);
    res.json({ mensaje: 'Servicio quitado de la reparación' });
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Registrar un abono/pago
app.post('/api/reparaciones/:id/pagos', verificarSesion, soloEmpleado, async (req, res) => {
  const { monto, metodo_pago } = req.body;
  if (!monto || monto <= 0) return res.status(400).json({ error: 'El monto debe ser mayor a cero' });

  try {
    await pool.query(
      `INSERT INTO pagos (reparacion_id, monto, metodo_pago, usuario_id) VALUES (?, ?, ?, ?)`,
      [req.params.id, monto, metodo_pago || null, req.usuario.id]
    );
    await recalcularTotales(req.params.id);
    res.status(201).json({ mensaje: 'Abono registrado correctamente' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// ============================================
// PDF: Orden de reparación y Factura
// Se descargan automáticamente y pueden volver a descargarse
// desde el historial (detalle de la reparación / facturación)
// ============================================
app.get('/api/reparaciones/:id/pdf/orden', verificarSesion, async (req, res) => {
  try {
    const bytes = await generarOrdenPDF(pool, req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="orden-${req.params.id}.pdf"`);
    res.send(Buffer.from(bytes));
  } catch (error) {
    console.error('Error generando PDF de orden:', error);
    res.status(500).json({ error: 'No se pudo generar el PDF de la orden' });
  }
});

app.get('/api/reparaciones/:id/pdf/factura', verificarSesion, async (req, res) => {
  try {
    const bytes = await generarFacturaPDF(pool, req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="factura-${req.params.id}.pdf"`);
    res.send(Buffer.from(bytes));
  } catch (error) {
    console.error('Error generando PDF de factura:', error);
    res.status(500).json({ error: 'No se pudo generar el PDF de la factura' });
  }
});

// ============================================
// CONFIGURACIÓN (solo administrador)
// ============================================
app.get('/api/configuracion', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [[config]] = await pool.query('SELECT * FROM configuracion WHERE id = 1');
    res.json(config);
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Ruta pública (con sesión) para que facturas/órdenes puedan mostrar el nombre del negocio
app.get('/api/configuracion/publica', verificarSesion, async (req, res) => {
  try {
    const [[config]] = await pool.query(
      'SELECT nombre_negocio, nit, telefono, direccion, mensaje_garantia FROM configuracion WHERE id = 1'
    );
    res.json(config);
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.put('/api/configuracion', verificarSesion, soloAdministrador, async (req, res) => {
  const { nombre_negocio, nit, telefono, direccion, mensaje_garantia } = req.body;
  try {
    await pool.query(
      `UPDATE configuracion SET nombre_negocio=?, nit=?, telefono=?, direccion=?, mensaje_garantia=? WHERE id=1`,
      [nombre_negocio, nit || null, telefono || null, direccion || null, mensaje_garantia || null]
    );
    res.json({ mensaje: 'Configuración actualizada correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// ============================================
// REPORTES (solo administrador)
// ============================================
app.get('/api/reportes/ingresos-mensuales', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT DATE_FORMAT(fecha_pago, '%Y-%m') AS mes, SUM(monto) AS total
       FROM pagos
       WHERE fecha_pago >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
       GROUP BY mes ORDER BY mes`
    );
    res.json(filas);
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

app.get('/api/reportes/estados', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT estado, COUNT(*) AS cantidad FROM reparaciones GROUP BY estado`
    );
    res.json(filas);
  } catch (error) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Ingresos totales abonados, agrupados por el empleado que registró cada pago
app.get('/api/reportes/ingresos-por-empleado', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT u.nombre, COALESCE(SUM(p.monto), 0) AS total, COUNT(p.id) AS cantidad_pagos
       FROM usuarios u
       LEFT JOIN pagos p ON p.usuario_id = u.id
       WHERE u.rol = 'empleado'
       GROUP BY u.id, u.nombre
       ORDER BY total DESC`
    );
    res.json(filas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Reparaciones agrupadas por tipo de equipo y por marca más común
app.get('/api/reportes/equipos', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [porTipo] = await pool.query(
      `SELECT tipo_equipo, COUNT(*) AS cantidad FROM reparaciones GROUP BY tipo_equipo ORDER BY cantidad DESC`
    );
    const [porMarca] = await pool.query(
      `SELECT marca, COUNT(*) AS cantidad FROM reparaciones
       WHERE marca IS NOT NULL AND marca != ''
       GROUP BY marca ORDER BY cantidad DESC LIMIT 8`
    );
    res.json({ porTipo, porMarca });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Servicios que más ingresos generan (no solo los más vendidos en cantidad)
app.get('/api/reportes/servicios-rentables', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT nombre_servicio AS nombre,
              SUM(precio_cobrado * cantidad) AS ingresos,
              SUM(cantidad) AS veces_vendido
       FROM detalle_reparacion
       GROUP BY nombre_servicio
       ORDER BY ingresos DESC
       LIMIT 8`
    );
    res.json(filas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Tiempo promedio de reparación (días entre ingreso y entrega), general y por tipo de equipo
app.get('/api/reportes/tiempo-promedio', verificarSesion, soloAdministrador, async (req, res) => {
  try {
    const [[general]] = await pool.query(
      `SELECT ROUND(AVG(DATEDIFF(fecha_entrega, fecha_ingreso)), 1) AS promedio_dias
       FROM reparaciones
       WHERE estado = 'Entregado' AND fecha_entrega IS NOT NULL`
    );
    const [porTipo] = await pool.query(
      `SELECT tipo_equipo, ROUND(AVG(DATEDIFF(fecha_entrega, fecha_ingreso)), 1) AS promedio_dias
       FROM reparaciones
       WHERE estado = 'Entregado' AND fecha_entrega IS NOT NULL
       GROUP BY tipo_equipo
       ORDER BY promedio_dias DESC`
    );
    res.json({ promedioDias: general.promedio_dias || 0, porTipo });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = app;

// Permite correr el servidor localmente con "npm run dev"
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`✅ Servidor corriendo en http://localhost:${PORT}`);
  });
}
