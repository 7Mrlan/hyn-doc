import { ElInput, ElMessage } from 'element-plus';
import type { HynRuntime } from '@7mrlan/hyn-ui/runtime';
import i18n, { docsLocale } from '@/i18n';
import { docsDepartmentTree } from '@/fixtures/departments';

/** 创建独立文档站的 HYN 宿主运行时。 */
export const createDocsHynRuntime = (): HynRuntime => {
  return {
    locale: docsLocale,
    t: (key: string, values?: Record<string, unknown>): string => i18n.global.t(key, values as never),
    formatTime: (value: string | number | Date | undefined): string => {
      if (value === undefined) {
        return '';
      }
      const date = value instanceof Date ? value : new Date(value);
      if (Number.isNaN(date.getTime())) {
        throw new Error(`Cannot format invalid HYN date value: ${String(value)}`);
      }
      return new Intl.DateTimeFormat(docsLocale.value === 'zh_CN' ? 'zh-CN' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'medium'
      }).format(date);
    },
    hasPermissions: (): boolean => true,
    modal: {
      msgError: (message: string): void => {
        ElMessage.error(message);
      },
      msgSuccess: (message: string): void => {
        ElMessage.success(message);
      }
    },
    loadDeptTree: async () => structuredClone(docsDepartmentTree),
    hostComponents: {
      editor: ElInput,
      fileUpload: ElInput,
      iconSelect: ElInput,
      imageUpload: ElInput
    },
    // 文档站没有后端，用定时进度模拟上传；支持 abort 取消和 query.simulateError 演示失败态。
    uploadFile: ({ file, query, onProgress, signal }) =>
      new Promise((resolve, reject) => {
        let percent = 0;
        let timer = 0;
        const cleanup = (): void => {
          window.clearInterval(timer);
          signal.removeEventListener('abort', handleAbort);
        };
        const handleAbort = (): void => {
          cleanup();
          reject(new DOMException('Upload cancelled', 'AbortError'));
        };
        if (signal.aborted) {
          handleAbort();
          return;
        }
        signal.addEventListener('abort', handleAbort);
        timer = window.setInterval(() => {
          percent = Math.min(100, percent + 12);
          onProgress(percent);
          if (percent < 100) {
            return;
          }
          cleanup();
          if (query.simulateError === 'true') {
            reject(new Error(i18n.global.t('hynDocs.upload.live.simulatedError')));
            return;
          }
          resolve({ fileName: `plugins/${Date.now()}_${file.name}`, url: `/uploads/${file.name}` });
        }, 90);
      })
  };
};
