'use client';

import { useLanguage } from '@/hooks/use-language';

export default function TermsPage() {
  const { locale } = useLanguage();

  if (locale === 'th') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 prose dark:prose-invert">
        <h1>ข้อกำหนดการใช้งาน</h1>
        <p><strong>มีผลตั้งแต่:</strong> 1 มกราคม 2025</p>

        <h2>1. การยอมรับข้อกำหนด</h2>
        <p>โดยการใช้บริการ SaveClip (&ldquo;บริการ&rdquo;) คุณยอมรับข้อกำหนดเหล่านี้ทั้งหมด หากคุณไม่ยอมรับ กรุณาอย่าใช้บริการ</p>

        <h2>2. คำอธิบายบริการ</h2>
        <p>SaveClip เป็นเครื่องมือที่ช่วยให้ผู้ใช้แปลงและดาวน์โหลดเนื้อหาจากแพลตฟอร์มวิดีโอสาธารณะในรูปแบบ MP4 และ MP3 บริการนี้มีไว้สำหรับการดาวน์โหลดเนื้อหาที่ผู้ใช้มีสิทธิ์เท่านั้น</p>

        <h2>3. การใช้งานที่ยอมรับได้</h2>
        <ul>
          <li>ดาวน์โหลดเฉพาะเนื้อหาที่คุณเป็นเจ้าของหรือมีสิทธิ์ตามกฎหมาย</li>
          <li>ห้ามใช้บริการเพื่อละเมิดลิขสิทธิ์หรือทรัพย์สินทางปัญญาของผู้อื่น</li>
          <li>ห้ามใช้บริการในลักษณะที่ผิดกฎหมายหรือเป็นอันตราย</li>
          <li>ห้ามพยายามเข้าถึงระบบโดยไม่ได้รับอนุญาต</li>
          <li>ห้ามใช้ bot หรือเครื่องมืออัตโนมัติเพื่อเข้าถึงบริการ</li>
        </ul>

        <h2>4. ข้อจำกัดความรับผิดชอบ</h2>
        <p>บริการนี้ให้บริการ &ldquo;ตามสภาพ&rdquo; โดยไม่มีการรับประกันใด ๆ ผู้ใช้เป็นผู้รับผิดชอบแต่เพียงผู้เดียวสำหรับการใช้งานของตน SaveClip ไม่รับผิดชอบต่อเนื้อหาที่ผู้ใช้ดาวน์โหลด</p>

        <h2>5. การจำกัดอัตราการใช้งาน</h2>
        <p>เพื่อรักษาคุณภาพบริการ เราจำกัดจำนวนคำขอต่อผู้ใช้ต่อชั่วโมง การใช้งานมากเกินไปอาจทำให้ถูกระงับชั่วคราว</p>

        <h2>6. การเปลี่ยนแปลงข้อกำหนด</h2>
        <p>เราอาจแก้ไขข้อกำหนดเหล่านี้ได้ตลอดเวลา การใช้บริการต่อหลังการเปลี่ยนแปลงถือว่าคุณยอมรับข้อกำหนดใหม่</p>

        <h2>7. การสิ้นสุดบริการ</h2>
        <p>เราสงวนสิทธิ์ในการระงับหรือยกเลิกการเข้าถึงบริการของผู้ใช้ที่ละเมิดข้อกำหนดเหล่านี้</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 prose dark:prose-invert">
      <h1>Terms of Service</h1>
      <p><strong>Effective date:</strong> January 1, 2025</p>

      <h2>1. Acceptance of Terms</h2>
      <p>By using SaveClip (&ldquo;the Service&rdquo;), you agree to these terms in full. If you do not agree, please do not use the Service.</p>

      <h2>2. Description of Service</h2>
      <p>SaveClip is a tool that allows users to convert and download content from public video platforms in MP4 and MP3 formats. The Service is intended only for downloading content that users have the right to access.</p>

      <h2>3. Acceptable Use</h2>
      <ul>
        <li>Only download content you own or have legal rights to.</li>
        <li>Do not use the Service to infringe on the copyright or intellectual property of others.</li>
        <li>Do not use the Service in any illegal or harmful manner.</li>
        <li>Do not attempt to gain unauthorized access to the system.</li>
        <li>Do not use bots or automated tools to access the Service.</li>
      </ul>

      <h2>4. Limitation of Liability</h2>
      <p>The Service is provided &ldquo;as is&rdquo; without warranty of any kind. Users are solely responsible for their use. SaveClip is not liable for the content users download.</p>

      <h2>5. Rate Limiting</h2>
      <p>To maintain service quality, we limit the number of requests per user per hour. Excessive use may result in temporary suspension.</p>

      <h2>6. Changes to Terms</h2>
      <p>We may modify these terms at any time. Continued use of the Service after changes constitutes acceptance of the new terms.</p>

      <h2>7. Termination</h2>
      <p>We reserve the right to suspend or terminate access for users who violate these terms.</p>
    </div>
  );
}
