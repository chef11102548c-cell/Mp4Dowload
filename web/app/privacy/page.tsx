'use client';

import { useLanguage } from '@/hooks/use-language';

export default function PrivacyPage() {
  const { locale } = useLanguage();

  if (locale === 'th') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 prose dark:prose-invert">
        <h1>นโยบายความเป็นส่วนตัว</h1>
        <p><strong>มีผลตั้งแต่:</strong> 1 มกราคม 2025</p>

        <h2>1. ข้อมูลที่เราเก็บรวบรวม</h2>
        <p>เราเก็บข้อมูลน้อยที่สุดเท่าที่จำเป็น:</p>
        <ul>
          <li><strong>ที่อยู่ IP (แบบแฮช):</strong> เก็บเฉพาะเพื่อจำกัดอัตราการใช้งาน ไม่สามารถระบุตัวตนย้อนกลับได้</li>
          <li><strong>URL ที่ส่งมา:</strong> ใช้เพื่อประมวลผลคำขอเท่านั้น ไม่เก็บถาวร</li>
          <li><strong>ไฟล์ที่แปลง:</strong> ถูกลบอัตโนมัติหลัง 20 นาที</li>
        </ul>

        <h2>2. ข้อมูลที่เราไม่เก็บ</h2>
        <ul>
          <li>ไม่เก็บชื่อ อีเมล หรือข้อมูลส่วนบุคคลใด ๆ</li>
          <li>ไม่ใช้คุกกี้ติดตาม (tracking cookies)</li>
          <li>ไม่ใช้เครื่องมือวิเคราะห์ข้อมูลจากบุคคลที่สาม</li>
          <li>ไม่ขายหรือแบ่งปันข้อมูลกับบุคคลที่สาม</li>
        </ul>

        <h2>3. การเก็บรักษาข้อมูล</h2>
        <ul>
          <li>ข้อมูล IP ที่แฮชแล้วจะถูกลบอัตโนมัติหลัง 1 ชั่วโมง</li>
          <li>ไฟล์ที่แปลงจะถูกลบจากระบบภายใน 20 นาที</li>
          <li>ข้อมูลงานในคิวจะถูกลบภายใน 1 ชั่วโมง</li>
        </ul>

        <h2>4. ความปลอดภัย</h2>
        <p>เราใช้มาตรการความปลอดภัยที่เหมาะสม รวมถึงการเข้ารหัส HTTPS, Cloudflare Turnstile, และการจำกัดอัตราการใช้งาน</p>

        <h2>5. การเปลี่ยนแปลงนโยบาย</h2>
        <p>เราอาจปรับปรุงนโยบายนี้ได้ การเปลี่ยนแปลงจะมีผลทันทีเมื่อเผยแพร่บนเว็บไซต์</p>

        <h2>6. ติดต่อเรา</h2>
        <p>หากมีคำถามเกี่ยวกับความเป็นส่วนตัว กรุณาใช้หน้า <a href="/takedown">แจ้งลบเนื้อหา/ติดต่อ</a></p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 prose dark:prose-invert">
      <h1>Privacy Policy</h1>
      <p><strong>Effective date:</strong> January 1, 2025</p>

      <h2>1. Information We Collect</h2>
      <p>We collect the minimum data necessary:</p>
      <ul>
        <li><strong>Hashed IP address:</strong> Used solely for rate limiting. Cannot be reversed to identify you.</li>
        <li><strong>Submitted URLs:</strong> Used only to process your request. Not stored permanently.</li>
        <li><strong>Converted files:</strong> Automatically deleted after 20 minutes.</li>
      </ul>

      <h2>2. Information We Do Not Collect</h2>
      <ul>
        <li>No names, emails, or personal information</li>
        <li>No tracking cookies</li>
        <li>No third-party analytics</li>
        <li>No selling or sharing data with third parties</li>
      </ul>

      <h2>3. Data Retention</h2>
      <ul>
        <li>Hashed IP data is automatically purged after 1 hour</li>
        <li>Converted files are deleted from storage within 20 minutes</li>
        <li>Job queue data is purged within 1 hour</li>
      </ul>

      <h2>4. Security</h2>
      <p>We employ appropriate security measures including HTTPS encryption, Cloudflare Turnstile verification, and rate limiting.</p>

      <h2>5. Changes to This Policy</h2>
      <p>We may update this policy. Changes take effect immediately upon publication on this website.</p>

      <h2>6. Contact</h2>
      <p>For privacy-related questions, please use our <a href="/takedown">Contact / Takedown</a> page.</p>
    </div>
  );
}
