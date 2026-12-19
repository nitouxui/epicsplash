// Credited entries from the community's Magikarp BREAK gallery.
// The Shiny template is a creation resource, not a finished token.
const base = './assets/break/';
const ger = ['Ger Dooley', 'https://x.com/DooleyGer11198'];
const paulo = ['Paulo to the Peak', 'https://www.instagram.com/paulotothepeak/'];
function artwork(file, title, [credit, url], corners) {
  const id = file.split('.')[0];
  return {id, kind:'art', title, credit, url, corners, image:base + file, thumb:base + id + '-thumb.webp'};
}
export const stock = [
  {...artwork('magikarp-break-token.png', 'Magikarp BREAK · Original', ['Unown']),
    image:'./assets/magikarp-break-token.png'},
  artwork('paulo.png', 'Magikarp BREAK', paulo),
  artwork('shiny.png', 'Shiny Magikarp BREAK', paulo),
  artwork('waterfall.jpg', 'Magikarp BREAK · 01', ['@delicate_fool']),
  artwork('forest.jpg', 'Magikarp BREAK · 02', ['@delicate_fool']),
  artwork('lvrieling.png', 'Get Epic Splashed!', ['@LVrieling']),
  // Corners TL, TR, BL, BR measured on the original photos at 800px wide.
  artwork('math.jpg', '30 + 10 = ?', ger, [46,33,762,34,36,568,784,554]),
  artwork('tax.jpg', 'Tax', ger, [95,103,676,94,84,525,697,520]),
  artwork('pikarp.jpg', 'Pikarp!?', ger, [137,107,700,91,134,506,705,498])
];
export const originalId = stock[0].id;

export function tokenLayout(width, height, w, h) {
  const rotate = width > height;
  const targetWidth = rotate ? h : w;
  const targetHeight = rotate ? w : h;
  const scale = Math.min(targetWidth / width, targetHeight / height);
  return {rotate, x:(targetWidth - width*scale)/2, y:(targetHeight - height*scale)/2,
    width:width*scale, height:height*scale};
}

// Frame just the physical card for printing. Keep the author's full photo in the viewer.
function framePhoto(bitmap, corners, w, h) {
  const output = document.createElement('canvas');
  output.width = w;
  output.height = h;
  const ctx = output.getContext('2d');
  const [ax,ay,bx,by,cx,cy,dx,dy] = corners.map(n => n * bitmap.width / 800);
  for (let row = 0; row < h; row++) {
    const t = (row + .5) / h;
    const left = ax + (cx - ax) * t, top = ay + (cy - ay) * t;
    const right = bx + (dx - bx) * t, end = by + (dy - by) * t;
    const angle = Math.atan2(end - top, right - left);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, row, w, 1);
    ctx.clip();
    ctx.translate(0, row + .5);
    ctx.scale(w / Math.hypot(right - left, end - top), h / (cy - ay));
    ctx.rotate(-angle);
    ctx.drawImage(bitmap, -left, -top);
    ctx.restore();
  }
  return output;
}

export async function tokenForPDF(item, load) {
  const blob = await load(item);
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 756;
    canvas.height = 1056;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const source = item.corners ? framePhoto(bitmap, item.corners, canvas.height, canvas.width) : bitmap;
    const box = tokenLayout(source.width, source.height, canvas.width, canvas.height);
    if (box.rotate) {
      ctx.translate(0, canvas.height);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.drawImage(source, box.x, box.y, box.width, box.height);
    return {data:canvas.toDataURL('image/jpeg', .94), fallback:false};
  } finally {
    bitmap.close();
  }
}
