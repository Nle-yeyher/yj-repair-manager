-- ============================================
-- YJ Repair Manager - Script de Base de Datos
-- Motor: MySQL 5.7+ / 8.0 (compatible TiDB Cloud, Clever Cloud, Aiven)
-- ============================================

-- Charset recomendado para nombres y direcciones en español
SET NAMES utf8mb4;

-- ============================================
-- TABLA: usuarios
-- ============================================
CREATE TABLE usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  correo VARCHAR(100) NOT NULL UNIQUE,
  contrasena VARCHAR(255) NOT NULL, -- se guarda con hash (bcrypt)
  rol ENUM('administrador', 'empleado') NOT NULL DEFAULT 'empleado',
  activo TINYINT(1) NOT NULL DEFAULT 1,
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- TABLA: clientes
-- ============================================
CREATE TABLE clientes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  cedula VARCHAR(20) NOT NULL UNIQUE,
  telefono VARCHAR(20),
  whatsapp VARCHAR(20),
  correo VARCHAR(100),
  direccion VARCHAR(255),
  fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Índice para búsquedas rápidas por nombre
CREATE INDEX idx_clientes_nombre ON clientes(nombre);

-- ============================================
-- TABLA: servicios (catálogo)
-- ============================================
CREATE TABLE servicios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  categoria ENUM('computador', 'celular') NOT NULL,
  precio DECIMAL(10,0) NOT NULL DEFAULT 0, -- pesos colombianos, sin centavos
  estado ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo',
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- TABLA: reparaciones
-- ============================================
CREATE TABLE reparaciones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  numero_orden VARCHAR(20) NOT NULL UNIQUE, -- ej: OR-0001 (se genera en backend)
  cliente_id INT NOT NULL,
  usuario_id INT NOT NULL, -- quién registró la reparación
  tipo_equipo VARCHAR(50) NOT NULL, -- Computador / Celular / Portátil / etc
  marca VARCHAR(50),
  modelo VARCHAR(50),
  serial VARCHAR(100),
  accesorios TEXT,
  estado ENUM(
    'Recibido',
    'En diagnóstico',
    'En reparación',
    'Esperando aprobación',
    'Reparado',
    'Entregado',
    'Cancelado'
  ) NOT NULL DEFAULT 'Recibido',
  fecha_ingreso DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_entrega DATETIME NULL,
  observaciones TEXT,
  subtotal DECIMAL(10,0) NOT NULL DEFAULT 0,
  total DECIMAL(10,0) NOT NULL DEFAULT 0,
  abono DECIMAL(10,0) NOT NULL DEFAULT 0,
  saldo DECIMAL(10,0) NOT NULL DEFAULT 0,
  CONSTRAINT fk_reparaciones_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id),
  CONSTRAINT fk_reparaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_reparaciones_estado ON reparaciones(estado);
CREATE INDEX idx_reparaciones_cliente ON reparaciones(cliente_id);

-- ============================================
-- TABLA: detalle_reparacion
-- Guarda el precio COBRADO al momento (no referencia el precio actual del catálogo)
-- ============================================
CREATE TABLE detalle_reparacion (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reparacion_id INT NOT NULL,
  servicio_id INT NULL, -- referencia informativa; puede quedar NULL si el servicio se borra
  nombre_servicio VARCHAR(150) NOT NULL, -- copia del nombre al momento de facturar
  precio_cobrado DECIMAL(10,0) NOT NULL, -- copia del precio al momento de facturar (regla crucial)
  cantidad INT NOT NULL DEFAULT 1,
  CONSTRAINT fk_detalle_reparacion FOREIGN KEY (reparacion_id) REFERENCES reparaciones(id) ON DELETE CASCADE,
  CONSTRAINT fk_detalle_servicio FOREIGN KEY (servicio_id) REFERENCES servicios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- TABLA: pagos
-- Historial de abonos por reparación (permite varios abonos parciales)
-- ============================================
CREATE TABLE pagos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reparacion_id INT NOT NULL,
  monto DECIMAL(10,0) NOT NULL,
  metodo_pago VARCHAR(50), -- Efectivo, Transferencia, Nequi, etc.
  fecha_pago DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  usuario_id INT NOT NULL,
  CONSTRAINT fk_pagos_reparacion FOREIGN KEY (reparacion_id) REFERENCES reparaciones(id) ON DELETE CASCADE,
  CONSTRAINT fk_pagos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- TABLA: configuracion
-- Fila única con los datos del negocio para los PDF
-- ============================================
CREATE TABLE configuracion (
  id INT PRIMARY KEY DEFAULT 1,
  nombre_negocio VARCHAR(150) NOT NULL DEFAULT 'YJ Repair',
  nit VARCHAR(50),
  telefono VARCHAR(20),
  direccion VARCHAR(255),
  mensaje_garantia TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Fila inicial obligatoria (solo existirá esta)
INSERT INTO configuracion (id, nombre_negocio, nit, telefono, direccion, mensaje_garantia)
VALUES (1, 'YJ Repair', '', '', '', 'Garantía de 30 días sobre la mano de obra realizada.');

-- ============================================
-- TABLA: accesos
-- Registra cada inicio de sesión exitoso, para que el
-- administrador pueda ver quién entró y cuándo.
-- ============================================
CREATE TABLE accesos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  fecha_acceso DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip VARCHAR(64),
  CONSTRAINT fk_accesos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_accesos_usuario ON accesos(usuario_id);

-- ============================================
-- USUARIO ADMINISTRADOR INICIAL
-- IMPORTANTE: la contraseña debe insertarse ya con hash bcrypt desde el backend,
-- no en texto plano. Este INSERT es solo un placeholder de ejemplo:
-- ============================================
-- INSERT INTO usuarios (nombre, correo, contrasena, rol)
-- VALUES ('Administrador', 'admin@yjrepair.com', '<hash_bcrypt_aqui>', 'administrador');
