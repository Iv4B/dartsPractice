const ranges = [[0, 40], [41, 80], [81, 120], [121, 170]];
export const dateLabel = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

export function checkoutSeries(history, range) {
  const [min, max] = ranges[range];
  return history
    .filter(visit => visit.result === 'Checkout' && visit.target >= min && visit.target <= max
      && (visit.mode === 'random' || visit.mode === 'finishing'))
    .map(visit => ({ ...visit, dartCount: visit.dartCount ?? visit.darts.length }))
    .sort((first, second) => Date.parse(first.date) - Date.parse(second.date));
}

export function drawCheckoutChart(canvas, visits) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = width * pixelRatio;
  canvas.height = height * pixelRatio;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(pixelRatio, pixelRatio);
  context.font = '12px system-ui, sans-serif';
  const max = Math.max(3, ...visits.map(visit => visit.dartCount));
  const step = Math.ceil(max / 4);
  const ceiling = Math.ceil(max / step) * step;
  const left = Math.max(32, context.measureText(String(ceiling)).width + 12);
  const right = width - 12;
  const top = 27;
  const bottom = height - 27;
  const plotY = count => bottom - (bottom - top) * count / ceiling;
  const plotX = index => visits.length === 1 ? (left + right) / 2
    : left + (right - left) * index / (visits.length - 1);

  context.fillStyle = '#becfc1';
  context.fillText('Darts used', left, 12);
  context.textAlign = 'right';
  for (let tick = 0; tick <= ceiling; tick += step) {
    const y = plotY(tick);
    context.strokeStyle = '#405448';
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(right, y);
    context.stroke();
    context.fillText(String(tick), left - 7, y + 4);
  }

  context.textAlign = 'left';
  context.fillText(dateLabel.format(new Date(visits[0].date)), left, height - 6);
  if (visits.length > 1) {
    context.textAlign = 'right';
    context.fillText(dateLabel.format(new Date(visits.at(-1).date)), right, height - 6);
  }

  context.strokeStyle = '#c8fa86';
  context.fillStyle = '#c8fa86';
  context.lineWidth = 2;
  context.beginPath();
  visits.forEach((visit, index) => {
    const x = plotX(index);
    const y = plotY(visit.dartCount);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
  visits.forEach((visit, index) => {
    context.beginPath();
    context.arc(plotX(index), plotY(visit.dartCount), 3.5, 0, Math.PI * 2);
    context.fill();
  });
}
