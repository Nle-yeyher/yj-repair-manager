// ============================================
// YJ Repair Manager - Lógica de Reportes
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
  const usuario = await protegerPagina();
  if (!usuario) return;

  if (usuario.rol !== 'administrador') {
    document.getElementById('avisoSinPermisoReportes').style.display = 'block';
    return;
  }

  document.getElementById('contenidoReportes').style.display = 'block';

  try {
    const [respIngresos, respEstados, respTiempo, respEmpleado, respEquipos, respServicios] = await Promise.all([
      fetch('/api/reportes/ingresos-mensuales', { credentials: 'include' }),
      fetch('/api/reportes/estados', { credentials: 'include' }),
      fetch('/api/reportes/tiempo-promedio', { credentials: 'include' }),
      fetch('/api/reportes/ingresos-por-empleado', { credentials: 'include' }),
      fetch('/api/reportes/equipos', { credentials: 'include' }),
      fetch('/api/reportes/servicios-rentables', { credentials: 'include' }),
    ]);
    const ingresos = await respIngresos.json();
    const estados = await respEstados.json();
    const tiempo = await respTiempo.json();
    const porEmpleado = await respEmpleado.json();
    const equipos = await respEquipos.json();
    const servicios = await respServicios.json();

    new Chart(document.getElementById('graficaIngresos'), {
      type: 'line',
      data: {
        labels: ingresos.map(i => i.mes),
        datasets: [{
          label: 'Ingresos (COP)',
          data: ingresos.map(i => i.total),
          borderColor: '#2563EB',
          backgroundColor: 'rgba(37,99,235,0.15)',
          fill: true,
          tension: 0.3,
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });

    new Chart(document.getElementById('graficaEstados'), {
      type: 'doughnut',
      data: {
        labels: estados.map(e => e.estado),
        datasets: [{
          data: estados.map(e => e.cantidad),
          backgroundColor: ['#93C5FD', '#60A5FA', '#2563EB', '#1E3A8A', '#16A34A', '#059669', '#DC2626'],
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });

    // Tiempo promedio general (tarjeta) + por tipo de equipo (gráfica)
    document.getElementById('statTiempoPromedio').textContent = tiempo.promedioDias || '0';

    new Chart(document.getElementById('graficaTiempoPorTipo'), {
      type: 'bar',
      data: {
        labels: tiempo.porTipo.map(t => t.tipo_equipo),
        datasets: [{
          label: 'Días promedio',
          data: tiempo.porTipo.map(t => t.promedio_dias),
          backgroundColor: '#7C3AED',
          borderRadius: 6,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true } }
      }
    });

    // Ingresos por empleado
    new Chart(document.getElementById('graficaIngresosEmpleado'), {
      type: 'bar',
      data: {
        labels: porEmpleado.map(e => e.nombre),
        datasets: [{
          label: 'Total abonado gestionado (COP)',
          data: porEmpleado.map(e => e.total),
          backgroundColor: '#16A34A',
          borderRadius: 6,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } }
      }
    });

    // Reparaciones por tipo de equipo
    new Chart(document.getElementById('graficaTipoEquipo'), {
      type: 'doughnut',
      data: {
        labels: equipos.porTipo.map(t => t.tipo_equipo),
        datasets: [{
          data: equipos.porTipo.map(t => t.cantidad),
          backgroundColor: ['#2563EB', '#7C3AED', '#16A34A', '#D97706', '#DC2626', '#0891B2'],
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });

    // Marcas más comunes
    new Chart(document.getElementById('graficaMarcas'), {
      type: 'bar',
      data: {
        labels: equipos.porMarca.map(m => m.marca),
        datasets: [{
          label: 'Cantidad',
          data: equipos.porMarca.map(m => m.cantidad),
          backgroundColor: '#2563EB',
          borderRadius: 6,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });

    // Servicios más rentables (por ingresos, no solo por cantidad vendida)
    new Chart(document.getElementById('graficaServiciosRentables'), {
      type: 'bar',
      data: {
        labels: servicios.map(s => s.nombre),
        datasets: [{
          label: 'Ingresos generados (COP)',
          data: servicios.map(s => s.ingresos),
          backgroundColor: '#D97706',
          borderRadius: 6,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true } }
      }
    });
  } catch (error) {
    console.error('Error al cargar reportes:', error);
  }
});
