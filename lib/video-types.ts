export type Platform = 'tiktok' | 'youtube';
export type FormatMode = 'mp4' | 'mp3';

export interface DownloadOption {
  id: string;
  format: FormatMode;
  label: string;
  sublabel: string;
  downloadUrl: string;
  filename: string;
  variant: 'primary' | 'dark';
}

export interface VideoInfoResponse {
  platform: Platform;
  title: string;
  author: string;
  duration: string;
  thumbnail: string;
  options: DownloadOption[];
}
