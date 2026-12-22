// One bounded automatic run per new project with a domain. Each batch costs at most one credit.
export const INITIAL_BRAIN_BATCHES = 4;
export const brainSetupNotice = `ساخت خودکار حافظه با OpenAI با ارسال عنوان‌ها و واژه‌های سایت، حداکثر ${INITIAL_BRAIN_BATCHES.toLocaleString("fa")} اعتبار مصرف می‌کند.`;
