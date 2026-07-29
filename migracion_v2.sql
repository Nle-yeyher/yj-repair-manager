-- ============================================
-- YJ Repair Manager - Migración v2
-- Ejecuta esto UNA VEZ si tu base de datos ya existía
-- desde antes (no vuelvas a correr base_de_datos.sql completo,
-- eso borraría tus datos).
-- ============================================

CREATE TABLE IF NOT EXISTS accesos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  fecha_acceso DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip VARCHAR(64),
  CONSTRAINT fk_accesos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_accesos_usuario ON accesos(usuario_id);
