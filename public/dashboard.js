// ============================================
// YJ Repair Manager - Lógica del Dashboard
// ============================================

function formatearPesos(valor) {
  return '$' + Number(valor).toLocaleString('es-CO');
}

async function cargarEstadisticas() {
  try {
    const respuesta = await fetch('/api/dashboard/estadisticas', { credentials: 'include' });
    if (!respuesta.ok) return;

    const datos = await respuesta.json();

    document.getElementById('statEnReparacion').textContent = datos.enReparacion;
    document.getElementById('statEntregados').textContent = datos.entregadosMes;
    document.getElementById('statDineroMes').textContent = formatearPesos(datos.dineroMes);

    dibujarGrafica(datos.serviciosMasVendidos);
  } catch (error) {
    console.error('Error al cargar estadísticas:', error);
  }
}

function dibujarGrafica(servicios) {
  const ctx = document.getElementById('graficaServicios');

  const etiquetas = servicios.length ? servicios.map(s => s.nombre) : ['Sin datos aún'];
  const valores = servicios.length ? servicios.map(s => s.cantidad) : [0];

  new Chart(ctx, {
    type: 'bar',
    data: {
      labels: etiquetas,
      datasets: [{
        label: 'Veces vendido',
        data: valores,
        backgroundColor: '#2563EB',
        borderRadius: 6,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { precision: 0 } }
      }
    }
  });
}

document.addEventListener('DOMContentLoaded', cargarEstadisticas);
