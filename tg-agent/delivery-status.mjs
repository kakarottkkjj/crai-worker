export function transferProgress(acceptedBytes, totalBytes) {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0 || !Number.isFinite(acceptedBytes)) return '';
  if (acceptedBytes >= totalBytes) return '⏳ Đang chờ xác nhận gửi tệp...';
  const ratio = Math.max(0, acceptedBytes) / totalBytes;
  const filled = Math.min(9, Math.floor(ratio * 10));
  const percent = Math.min(99, Math.floor(ratio * 100));
  return `📤 Đang gửi tệp: ${'█'.repeat(filled)}${'░'.repeat(10 - filled)} ${percent}%`;
}

export function finalDeliveryStatus({ expectsFile, sentCount }) {
  if (sentCount > 0) return '📎 Đã gửi tệp kết quả';
  if (expectsFile) return '⚠️ Chưa gửi được tệp kết quả';
  return '📝 Kết quả xử lý';
}
