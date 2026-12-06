# 📊 Control Financiero y Técnico de Proyectos (GORE)

Dashboard ejecutivo para visualizar en tiempo real el presupuesto, compromisos DAF, aportes privados/internacionales y avance físico de convenios mediante planillas Excel (`.xlsx`).

## ✨ Características principales
- **Procesamiento 100% local:** Los archivos Excel se leen directamente en el navegador mediante `SheetJS` (`xlsx`), garantizando privacidad total de los datos financieros.
- **Vista consolidada y por proyecto:** Permite cargar múltiples convenios simultáneamente y alternar entre una vista global de gerencia o el detalle individual.
- **Visualizaciones interactivas:** KPIs en CLP, gráficos de distribución por ítem/financiador, flujo mensual planificado vs. ejecutado y tabla filtrable de servicios y alertas.

## 🛠️ Stack Tecnológico
- **Frontend:** React + TypeScript + Vite
- **Estilos:** Tailwind CSS
- **Lectura de Excel:** SheetJS (`xlsx`)
- **Gráficos:** Recharts

## 🚀 Ejecución local

1. **Instalar dependencias:**
   ```bash
   npm install
