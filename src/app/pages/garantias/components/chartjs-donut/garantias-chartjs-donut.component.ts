import {
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);

export interface ChartjsDonutItem {
  key: string;
  label: string;
  count: number;
  color: string;
  pct: number;
}

@Component({
  selector: 'app-garantias-chartjs-donut',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './garantias-chartjs-donut.component.html',
  styleUrl: './garantias-chartjs-donut.component.scss'
})
export class GarantiasChartjsDonutComponent implements OnInit, OnChanges, OnDestroy {
  @ViewChild('chartCanvas', { static: true })
  chartCanvas!: ElementRef<HTMLCanvasElement>;

  @Input() items: ChartjsDonutItem[] = [];
  @Input() totalCount: number = 0;
  @Input() tasaAprobadas: number = 0;

  private chart: Chart | null = null;

  ngOnInit(): void {
    this.createChart();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.chart && (changes['items'] || changes['totalCount'])) {
      this.updateChart();
    }
  }

  ngOnDestroy(): void {
    if (this.chart) {
      this.chart.destroy();
      this.chart = null;
    }
  }

  private createChart(): void {
    const ctx = this.chartCanvas.nativeElement.getContext('2d');
    if (!ctx) return;

    const labels = this.items.map(it => it.label);
    const data = this.items.map(it => it.count);
    const colors = this.items.map(it => it.color);

    const config: ChartConfiguration<'doughnut'> = {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [
          {
            data: data.length > 0 && this.totalCount > 0 ? data : [1],
            backgroundColor: data.length > 0 && this.totalCount > 0 ? colors : ['#E5E5EA'],
            borderColor: '#FFFFFF',
            borderWidth: 3,
            hoverOffset: 8,
            borderRadius: 6,
            spacing: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '72%',
        animation: {
          animateScale: true,
          animateRotate: true,
          duration: 700
        },
        plugins: {
          legend: {
            display: false // Usamos nuestra leyenda HTML integrada para diseño consistente
          },
          tooltip: {
            enabled: this.totalCount > 0,
            backgroundColor: 'rgba(29, 29, 31, 0.92)',
            borderColor: 'rgba(255, 255, 255, 0.1)',
            borderWidth: 1,
            titleColor: '#FFFFFF',
            bodyColor: '#E5E5EA',
            padding: 10,
            boxPadding: 6,
            cornerRadius: 8,
            callbacks: {
              label: (context) => {
                const val = context.raw as number;
                const pct = this.totalCount ? Math.round((val / this.totalCount) * 100) : 0;
                return ` ${context.label}: ${val} exp. (${pct}%)`;
              }
            }
          }
        }
      }
    };

    this.chart = new Chart(ctx, config);
  }

  private updateChart(): void {
    if (!this.chart) return;

    const labels = this.items.map(it => it.label);
    const data = this.items.map(it => it.count);
    const colors = this.items.map(it => it.color);

    this.chart.data.labels = labels;
    if (this.totalCount > 0) {
      this.chart.data.datasets[0].data = data;
      this.chart.data.datasets[0].backgroundColor = colors;
      this.chart.options.plugins!.tooltip!.enabled = true;
    } else {
      this.chart.data.datasets[0].data = [1];
      this.chart.data.datasets[0].backgroundColor = ['#E5E5EA'];
      this.chart.options.plugins!.tooltip!.enabled = false;
    }

    this.chart.update();
  }
}
