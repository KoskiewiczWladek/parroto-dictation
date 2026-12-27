/**
 * Dán link Discord Webhook của bạn vào hằng số DISCORD_WEBHOOK_URL bên dưới.
 * Cách lấy: Discord Server -> Cài đặt kênh -> Tích hợp -> Webhooks -> Webhook mới -> Sao chép URL.
 */
export const DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1586666027411050670/8phb5X0rA_Mv07_xmasiqHYsV8HpN4IUmgCDwCIbxtxAoLTwvX6HO9IBd4QemQI0cgq0";

export type FeedbackCategory = 'bug' | 'feature' | 'other';

export interface FeedbackPayload {
  category: FeedbackCategory;
  message: string;
  contact?: string;
  honeypot?: string;
}

export interface FeedbackResult {
  ok: boolean;
  error?: string;
}

const COOLDOWN_STORAGE_KEY = 'potatop_feedback_last_sent_at';
export const FEEDBACK_COOLDOWN_MS = 60_000;

const PLACEHOLDER_WEBHOOK_URL = 'DAN_LINK_WEBHOOK_VAO_DAY';

const CATEGORY_META: Record<
  FeedbackCategory,
  { label: string; color: number; title: string }
> = {
  bug: {
    label: 'Báo lỗi (Bug)',
    color: 0xef4444,
    title: 'Báo lỗi mới từ Potatop',
  },
  feature: {
    label: 'Gợi ý tính năng mới',
    color: 0x3b82f6,
    title: 'Gợi ý tính năng mới từ Potatop',
  },
  other: {
    label: 'Góp ý khác',
    color: 0x94a3b8,
    title: 'Góp ý mới từ Potatop',
  },
};

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength - 3)}...`;
}

export function getRemainingCooldownSeconds(): number {
  try {
    const raw = window.localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) {
      return 0;
    }
    const lastSentAt = Number(raw);
    if (!Number.isFinite(lastSentAt) || lastSentAt <= 0) {
      return 0;
    }
    const remainingMs = FEEDBACK_COOLDOWN_MS - (Date.now() - lastSentAt);
    if (remainingMs <= 0) {
      return 0;
    }
    return Math.ceil(remainingMs / 1000);
  } catch {
    return 0;
  }
}

export function recordFeedbackSent(): void {
  try {
    window.localStorage.setItem(COOLDOWN_STORAGE_KEY, String(Date.now()));
  } catch {
    // Bỏ qua lỗi khi trình duyệt chặn localStorage (chế độ ẩn danh/bảo mật).
  }
}

export async function sendDiscordFeedback(
  payload: FeedbackPayload
): Promise<FeedbackResult> {
  // Bẫy bot (honeypot): nếu trường ẩn có nội dung thì giả lập thành công và không gửi request.
  if (payload.honeypot?.trim()) {
    return { ok: true };
  }

  const trimmedMessage = payload.message.trim();
  if (!trimmedMessage) {
    return {
      ok: false,
      error: 'Vui lòng nhập nội dung góp ý trước khi gửi.',
    };
  }

  const webhookUrl = DISCORD_WEBHOOK_URL.trim();
  if (!webhookUrl || webhookUrl === PLACEHOLDER_WEBHOOK_URL) {
    return {
      ok: false,
      error:
        'Chưa cấu hình Discord Webhook URL. Vui lòng dán link webhook vào DISCORD_WEBHOOK_URL trong src/lib/discordFeedback.ts.',
    };
  }

  const remaining = getRemainingCooldownSeconds();
  if (remaining > 0) {
    return {
      ok: false,
      error: `Bạn vừa gửi góp ý. Vui lòng đợi ${remaining} giây nữa để gửi tiếp.`,
    };
  }

  const meta = CATEGORY_META[payload.category] ?? CATEGORY_META.other;
  const trimmedContact = payload.contact?.trim() ?? '';
  const contactValue = trimmedContact
    ? truncate(trimmedContact, 256)
    : 'Không cung cấp';
  const pageUrl =
    typeof window !== 'undefined' && window.location?.href
      ? truncate(window.location.href, 1024)
      : 'Không xác định';
  const userAgent =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? truncate(navigator.userAgent, 1024)
      : 'Không xác định';

  const body = {
    embeds: [
      {
        title: meta.title,
        color: meta.color,
        fields: [
          {
            name: 'Loại góp ý',
            value: meta.label,
            inline: true,
          },
          {
            name: 'Thông tin liên hệ',
            value: contactValue,
            inline: true,
          },
          {
            name: 'Nội dung chi tiết',
            value: truncate(trimmedMessage, 1024),
            inline: false,
          },
          {
            name: 'Trang hiện tại',
            value: pageUrl,
            inline: false,
          },
          {
            name: 'Thiết bị / Trình duyệt',
            value: userAgent,
            inline: false,
          },
        ],
        timestamp: new Date().toISOString(),
        footer: {
          text: 'Potatop Feedback',
        },
      },
    ],
  };

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Không thể gửi góp ý (mã lỗi ${response.status}). Vui lòng thử lại sau.`,
      };
    }

    recordFeedbackSent();
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        'Không thể kết nối để gửi góp ý. Vui lòng kiểm tra mạng và thử lại sau.',
    };
  }
}
