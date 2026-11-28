'use client';

import { useState } from 'react';
import { useLanguage } from '@/hooks/use-language';

const DMCA_EMAIL = process.env.NEXT_PUBLIC_DMCA_EMAIL || 'dmca@example.com';

export default function TakedownPage() {
  const { locale } = useLanguage();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [url, setUrl] = useState('');
  const [details, setDetails] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const subject = encodeURIComponent(`[DMCA Takedown] ${url}`);
    const body = encodeURIComponent(
      `Name / Organization: ${name}\nContact Email: ${email}\nOriginal Content URL: ${url}\n\nDetails:\n${details}`,
    );
    window.location.href = `mailto:${DMCA_EMAIL}?subject=${subject}&body=${body}`;
    setSubmitted(true);
  };

  if (locale === 'th') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="prose dark:prose-invert mb-8">
          <h1>แจ้งลบเนื้อหา (DMCA / Takedown)</h1>
          <p>
            SaveClip เคารพสิทธิ์ในทรัพย์สินทางปัญญาของผู้อื่น หากคุณเชื่อว่าเนื้อหาของคุณถูกใช้งานผ่านบริการของเราโดยไม่ได้รับอนุญาต กรุณาแจ้งเราทราบ
          </p>
          <p>
            <strong>หมายเหตุ:</strong> SaveClip ไม่ได้โฮสต์เนื้อหาใด ๆ ไฟล์ที่ประมวลผลจะถูกลบอัตโนมัติหลัง 20 นาที เราทำหน้าที่เป็นเพียงเครื่องมือแปลงไฟล์
          </p>
          <h2>ติดต่อทางอีเมลโดยตรง</h2>
          <p>
            ส่งคำร้อง DMCA ได้ที่{' '}
            <a href={`mailto:${DMCA_EMAIL}`}>{DMCA_EMAIL}</a> หรือกรอกแบบฟอร์มด้านล่าง:
          </p>
          <ol>
            <li>ข้อมูลของเจ้าของลิขสิทธิ์</li>
            <li>URL ของเนื้อหาที่ถูกละเมิด</li>
            <li>คำอธิบายสิทธิ์ที่ถูกละเมิด</li>
            <li>ข้อมูลติดต่อของผู้ร้องเรียน</li>
          </ol>
        </div>

        {submitted ? (
          <div className="card p-6 text-center space-y-2">
            <div className="text-3xl">✅</div>
            <p className="font-semibold">เปิดโปรแกรมอีเมลเพื่อส่งคำร้องแล้ว</p>
            <p className="text-sm text-[var(--text-secondary)]">
              หากโปรแกรมอีเมลไม่เปิดอัตโนมัติ กรุณาส่งรายละเอียดไปที่{' '}
              <a href={`mailto:${DMCA_EMAIL}`} className="text-primary-600 underline">
                {DMCA_EMAIL}
              </a>
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">ชื่อ-นามสกุล / องค์กร</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-field"
                placeholder="ชื่อผู้ร้องเรียน"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">อีเมลติดต่อ</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="email@example.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">URL ของเนื้อหาต้นฉบับ</label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="input-field"
                placeholder="https://..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">รายละเอียดเพิ่มเติม</label>
              <textarea
                required
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="input-field resize-y"
                placeholder="อธิบายสิทธิ์และเนื้อหาที่ถูกละเมิด..."
              />
            </div>
            <button type="submit" className="btn-primary w-full">ส่งคำร้อง</button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="prose dark:prose-invert mb-8">
        <h1>DMCA / Takedown Request</h1>
        <p>
          SaveClip respects the intellectual property rights of others. If you believe that your content is being used through our service without authorization, please let us know.
        </p>
        <p>
          <strong>Note:</strong> SaveClip does not host any content. Processed files are automatically deleted after 20 minutes. We serve only as a conversion tool.
        </p>
        <h2>Direct Email Contact</h2>
        <p>
          Send DMCA notices directly to{' '}
          <a href={`mailto:${DMCA_EMAIL}`}>{DMCA_EMAIL}</a> or fill out the form below:
        </p>
        <ol>
          <li>Identification of the copyright owner</li>
          <li>URL of the infringing content</li>
          <li>Description of the rights being infringed</li>
          <li>Your contact information</li>
        </ol>
      </div>

      {submitted ? (
        <div className="card p-6 text-center space-y-2">
          <div className="text-3xl">✅</div>
          <p className="font-semibold">Email draft opened</p>
          <p className="text-sm text-[var(--text-secondary)]">
            If your email client did not open, please send your notice to{' '}
            <a href={`mailto:${DMCA_EMAIL}`} className="text-primary-600 underline">
              {DMCA_EMAIL}
            </a>
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Full Name / Organization</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
              placeholder="Your name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Contact Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
              placeholder="email@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">URL of Original Content</label>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="input-field"
              placeholder="https://..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Additional Details</label>
            <textarea
              required
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="input-field resize-y"
              placeholder="Describe the rights and content being infringed..."
            />
          </div>
          <button type="submit" className="btn-primary w-full">Submit Request</button>
        </form>
      )}
    </div>
  );
}
