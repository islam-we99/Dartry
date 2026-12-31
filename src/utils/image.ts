/**
 * Compresses an uploaded image file to a reasonably sized JPEG data URL
 * so invoice reference photos stay compact inside device storage.
 */
export function compressInvoicePhoto(file: File): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve({
        ok: false,
        error: 'الملف المختار مش صورة. اختار صورة بصيغة JPG أو PNG أو WebP.',
      });
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      resolve({
        ok: false,
        error: 'حجم الصورة كبير جدًا. اختار صورة أصغر أو صوّر الفاتورة بدقة أقل.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      resolve({
        ok: false,
        error: 'مقدرناش نقرأ الصورة. جرب تختارها تاني.',
      });
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        resolve({
          ok: false,
          error: 'الصورة مش واضحة أو صيغتها غير مدعومة. جرب صورة تانية.',
        });
      };
      img.onload = () => {
        const maxSide = 960;
        let width = img.width;
        let height = img.height;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            ok: false,
            error: 'المتصفح مقدرش يجهز الصورة. جرب متصفح أحدث أو احفظ بدون صورة.',
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        if (dataUrl.length > 700_000) {
          const smaller = canvas.toDataURL('image/jpeg', 0.45);
          resolve({ ok: true, dataUrl: smaller });
          return;
        }
        resolve({ ok: true, dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
