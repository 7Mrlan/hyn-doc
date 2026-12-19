<template>
  <div class="hyn-upload" :class="{ 'is-disabled': disabled }">
    <!-- 空闲/上传中和已上传两个状态共用同一位置切换，先出后进避免新旧内容叠影 -->
    <div ref="stageRef" class="hyn-upload__stage" :class="{ 'is-morphing': morphing }">
      <Transition
        name="hyn-upload-swap"
        mode="out-in"
        @before-leave="handleBeforeLeave"
        @enter="handleEnter"
        @after-enter="handleAfterEnter"
        @enter-cancelled="clearStageHeight"
        @leave-cancelled="clearStageHeight"
      >
      <div v-if="hasFile" key="file" class="hyn-upload__panel hyn-upload__file">
        <div class="hyn-upload__file-icon">
          <el-icon><Document /></el-icon>
        </div>
        <div class="hyn-upload__file-info">
          <div class="hyn-upload__file-name" :title="fileName">{{ fileName }}</div>
          <div class="hyn-upload__file-meta" role="status" aria-live="polite">
            <el-icon><CircleCheckFilled /></el-icon>
            <span>{{ t('app.hynUpload.uploaded') }}</span>
          </div>
        </div>
        <el-tooltip v-if="!disabled" :content="t('app.hynUpload.remove')" placement="top">
          <el-button class="hyn-upload__file-remove" text circle @click="handleRemove">
            <el-icon><Delete /></el-icon>
          </el-button>
        </el-tooltip>
      </div>

      <div v-else key="idle" class="hyn-upload__panel">
        <!-- el-upload 在上传期间保持挂载，进度层/失败层盖在同一个拖拽框内，框体不跳动 -->
        <el-upload
          ref="uploadRef"
          drag
          class="hyn-upload__dropzone"
          :class="{ 'is-uploading': uploading, 'is-failed': hasError }"
          :accept="accept"
          :show-file-list="false"
          :disabled="uploading || disabled || hasError"
          :before-upload="handleBeforeUpload"
          :http-request="handleHttpRequest"
        >
          <div class="hyn-upload__body" :class="{ 'is-hidden': uploading || hasFile || hasError }">
            <div class="hyn-upload__badge">
              <el-icon><UploadFilled /></el-icon>
            </div>
            <div class="hyn-upload__title">
              <span>{{ t('app.hynUpload.dragText') }}</span>
              <em>{{ t('app.hynUpload.chooseFile') }}</em>
            </div>
          </div>
          <Transition name="hyn-upload-progress" mode="out-in">
            <div v-if="uploading" key="progress" class="hyn-upload__overlay hyn-upload__progress-layer" role="status" aria-live="polite">
              <div class="hyn-upload__progress-head">
                <span class="hyn-upload__progress-label">{{ t('app.hynUpload.uploading') }}</span>
                <span class="hyn-upload__progress-value">{{ progress }}%</span>
              </div>
              <el-progress :percentage="progress" :show-text="false" :stroke-width="6" />
              <div class="hyn-upload__progress-actions">
                <el-button size="small" @click.stop="handleCancel">{{ t('app.hynUpload.cancel') }}</el-button>
              </div>
            </div>
            <div v-else-if="hasError" key="error" class="hyn-upload__overlay hyn-upload__error-layer" role="alert">
              <el-icon class="hyn-upload__error-icon"><WarningFilled /></el-icon>
              <div class="hyn-upload__error-title">{{ t('app.hynUpload.errorTitle') }}</div>
              <div class="hyn-upload__error-message" :title="errorMessage">{{ errorMessage }}</div>
              <div class="hyn-upload__error-actions">
                <el-button type="primary" size="small" @click.stop="handleRetry">{{ t('app.hynUpload.retry') }}</el-button>
                <el-button size="small" @click.stop="handleReselect">{{ t('app.hynUpload.reselect') }}</el-button>
              </div>
            </div>
          </Transition>
          <template #tip>
            <div v-if="showTip && resolvedTip" class="hyn-upload__hint">{{ resolvedTip }}</div>
          </template>
        </el-upload>
      </div>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { ElButton, ElIcon, ElProgress, ElTooltip, ElUpload } from 'element-plus';
import type { UploadInstance, UploadRawFile, UploadRequestOptions } from 'element-plus';
import { CircleCheckFilled, Delete, Document, UploadFilled, WarningFilled } from '@element-plus/icons-vue';
import { useHynI18n, useHynRuntime } from '@7mrlan/hyn-ui/runtime';
import type { HynUploadEmits, HynUploadProps } from './types';

/**
 * HYN 上传组件
 * 说明：通过运行时 uploadFile 上传单个文件，交互与 FilePickerRenderer 的拖拽区保持一致；
 *      上传进度盖在拖拽框内展示，支持上传中取消和失败后在框内重试，上传完成后先淡出拖拽框再升起文件卡片。
 */
const props = withDefaults(defineProps<HynUploadProps>(), {
  modelValue: '',
  fileType: () => [],
  // 通用组件默认不限制大小，传 0 或具体 MB 数由业务决定
  fileSize: 0,
  subDirectory: undefined,
  tip: undefined,
  showTip: true,
  disabled: false,
  uploadExtraData: undefined
});

const emit = defineEmits<HynUploadEmits>();
const { t } = useHynI18n();
const runtime = useHynRuntime();

const uploadRef = ref<UploadInstance>();
/** 状态切换期间锁定并过渡外框高度，让拖拽框和文件卡片之间连续变形 */
const stageRef = ref<HTMLElement | null>(null);
const morphing = ref(false);
const uploading = ref(false);
const progress = ref(0);
/** 当前进行中的请求控制器，取消上传和组件卸载时都需要中止它 */
const abortControllerRef = shallowRef<AbortController | null>(null);
/** 上传失败时保留原始文件，重试时不用让用户重新选一遍 */
const failedFile = shallowRef<UploadRawFile | null>(null);
/** 失败原因，非空即进入框内失败态 */
const errorMessage = ref('');

/** 原生文件选择器的 accept 属性 */
const accept = computed(() =>
  props.fileType.map(type => (type.startsWith('.') ? type : `.${type}`)).join(',')
);

/** 是否已有上传结果 */
const hasFile = computed(() => Boolean(props.modelValue));

/** 展示用文件名：路径最后一段 */
const fileName = computed(() => getFileName(props.modelValue));

/** 是否处于失败态 */
const hasError = computed(() => Boolean(errorMessage.value));

/** 提示文案：业务自定义优先，否则按格式和大小自动拼接 */
const resolvedTip = computed(() => {
  if (props.tip !== undefined) {
    return props.tip;
  }
  const types = props.fileType.length
    ? props.fileType.map(type => type.replace(/^\./, '')).join(t('app.hynUpload.fileTypeSeparator'))
    : '';
  if (types && props.fileSize) {
    return t('app.hynUpload.typeAndSizeTip', { types, size: props.fileSize });
  }
  if (types) {
    return t('app.hynUpload.typeTip', { types });
  }
  if (props.fileSize) {
    return t('app.hynUpload.sizeTip', { size: props.fileSize });
  }
  return '';
});

/** 上传 query：subDirectory 显式优先，附加参数只保留有效值并转成字符串 */
function buildUploadQuery(): Record<string, string> {
  const query: Record<string, string> = {};
  Object.entries(props.uploadExtraData ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      query[key] = String(value);
    }
  });
  if (props.subDirectory) {
    query.subDirectory = props.subDirectory;
  }
  return query;
}

/** 从完整路径或文件名中取最后一段作为展示名 */
function getFileName(path: string): string {
  if (!path) {
    return '';
  }
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return index > -1 ? path.slice(index + 1) : path;
}

/** 取小写扩展名，无扩展名时返回空字符串 */
function getFileExtension(name: string): string {
  const dotIndex = name.lastIndexOf('.');
  return dotIndex < 0 ? '' : name.slice(dotIndex + 1).toLowerCase();
}

/** 上传前校验格式、文件名和大小，校验通过后由 beginUpload 接管请求和状态 */
function handleBeforeUpload(file: UploadRawFile): boolean {
  if (props.fileType.length) {
    const fileExt = getFileExtension(file.name);
    const isTypeOk = props.fileType.some(type => type.replace(/^\./, '').toLowerCase() === fileExt);
    if (!isTypeOk) {
      runtime.modal.msgError(t('app.hynUpload.invalidType', { types: props.fileType.join('/') }));
      return false;
    }
  }
  // 文件名带英文逗号会和表单里逗号分隔的路径存储冲突
  if (file.name.includes(',')) {
    runtime.modal.msgError(t('app.hynUpload.invalidName'));
    return false;
  }
  if (props.fileSize) {
    const isLt = file.size / 1024 / 1024 < props.fileSize;
    if (!isLt) {
      runtime.modal.msgError(t('app.hynUpload.invalidSize', { size: props.fileSize }));
      return false;
    }
  }
  return true;
}

/** el-upload 自定义请求入口：传输交给 beginUpload，返回已决 Promise 结束内置 ajax 流程 */
function handleHttpRequest(options: UploadRequestOptions): Promise<void> {
  beginUpload(options.file as UploadRawFile);
  return Promise.resolve();
}

/**
 * 发起上传请求
 * 说明：通过运行时 uploadFile 执行传输，失败时保留原文件供重试，中止通过 AbortController 完成。
 */
function beginUpload(file: UploadRawFile): void {
  errorMessage.value = '';
  failedFile.value = null;
  uploading.value = true;
  progress.value = 0;

  const controller = new AbortController();
  abortControllerRef.value = controller;

  void runtime
    .uploadFile({
      file,
      query: buildUploadQuery(),
      signal: controller.signal,
      onProgress: percent => {
        if (abortControllerRef.value !== controller) {
          return;
        }
        // 成功后统一跳到 100，传输阶段封顶 99 避免提前显示完成
        progress.value = Math.min(99, Math.max(0, Math.round(percent)));
      }
    })
    .then(result => {
      if (abortControllerRef.value !== controller) {
        return;
      }
      abortControllerRef.value = null;
      handleUploadSuccess(result, file);
    })
    .catch(error => {
      if (abortControllerRef.value !== controller) {
        return;
      }
      abortControllerRef.value = null;
      if (controller.signal.aborted) {
        return;
      }
      handleUploadError(error, file);
    });
}

/** 上传成功：解析持久化路径后回写 v-model */
function handleUploadSuccess(result: { fileName?: string; url?: string }, file: UploadRawFile): void {
  try {
    const path = result?.fileName || result?.url;
    if (!path) {
      throw new Error(t('app.hynUpload.failed'));
    }
    progress.value = 100;
    resetUploadState();
    emit('update:modelValue', path);
    emit('success', { fileName: getFileName(path), storedPath: path, url: result.url || '' });
  } catch (error) {
    handleUploadError(error, file);
  }
}

/** 上传失败：保留原文件，在拖拽框内展示失败原因和重试入口 */
function handleUploadError(error: unknown, file: UploadRawFile): void {
  resetUploadState();
  failedFile.value = file;
  errorMessage.value = formatUploadErrorMessage(error);
}

/** 取消上传：中止请求并回到可重新选择文件的状态 */
function handleCancel(): void {
  const controller = abortControllerRef.value;
  abortControllerRef.value = null;
  controller?.abort();
  failedFile.value = null;
  errorMessage.value = '';
  resetUploadState();
}

/** 重试上传：直接复用失败文件重新发起请求 */
function handleRetry(): void {
  const file = failedFile.value;
  if (!file || uploading.value) {
    return;
  }
  beginUpload(file);
}

/** 放弃失败文件，回到初始拖拽区重新选择 */
function handleReselect(): void {
  failedFile.value = null;
  errorMessage.value = '';
  resetUploadState();
}

/** 切换开始前把外框锁定在当前高度，后续新状态入场时从旧尺寸平滑变形。 */
function handleBeforeLeave(): void {
  const stage = stageRef.value;
  if (!stage) {
    return;
  }
  morphing.value = true;
  stage.style.height = `${stage.getBoundingClientRect().height}px`;
}

/** 新状态入场时把外框高度过渡到目标面板高度。 */
function handleEnter(panel: Element): void {
  const stage = stageRef.value;
  if (!stage) {
    return;
  }
  stage.style.height = `${(panel as HTMLElement).offsetHeight}px`;
}

/** 入场结束后恢复自适应高度，避免固定高度影响后续布局或缩放。 */
function handleAfterEnter(): void {
  clearStageHeight();
}

/** 过渡中断或结束时清理外框显式高度和裁剪状态。 */
function clearStageHeight(): void {
  const stage = stageRef.value;
  morphing.value = false;
  if (stage) {
    stage.style.height = '';
  }
}

/** 清理上传中状态和 el-upload 内部文件队列，避免再次选择时受旧文件干扰 */
function resetUploadState(): void {
  uploading.value = false;
  progress.value = 0;
  uploadRef.value?.clearFiles();
}

/** 提取上传解析错误文本，非 Error 对象给出兜底文案 */
function formatUploadErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === 'string' && error) {
    return error;
  }
  return t('app.hynUpload.failed');
}

/** 删除已上传文件，清空 v-model 并通知父组件 */
function handleRemove(): void {
  const removedPath = props.modelValue;
  resetUploadState();
  emit('update:modelValue', '');
  emit('remove', removedPath);
}

onBeforeUnmount(() => {
  const controller = abortControllerRef.value;
  abortControllerRef.value = null;
  controller?.abort();
});
</script>

<style lang="scss" scoped>
/* 暖橘色系与侧栏、登录页保持一致：orange-600 作为焦点色，orange-700 承载文字，orange-100 做浅底 */
.hyn-upload {
  --hyn-upload-accent: #ea580c;
  --hyn-upload-accent-strong: #c2410c;
  --hyn-upload-accent-deep: #9a3412;
  --hyn-upload-accent-bright: #fb923c;
  --hyn-upload-border: rgba(234, 88, 12, 0.32);

  width: 100%;
}

.hyn-upload__stage {
  transition: height 0.28s cubic-bezier(0.32, 0.72, 0, 1);

  &.is-morphing {
    overflow: hidden;
  }
}

.hyn-upload__panel {
  will-change: transform, opacity;
}

.hyn-upload__dropzone {
  display: block;
  width: 100%;

  :deep(.el-upload) {
    display: block;
    width: 100%;
  }

  :deep(.el-upload-dragger) {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    min-height: 176px;
    padding: 28px 20px;
    overflow: hidden;
    border: 1.5px dashed var(--hyn-upload-border);
    border-radius: var(--app-radius-base, 10px);
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--hyn-upload-accent) 8%, var(--app-surface-bg, #ffffff)) 0%,
      color-mix(in srgb, var(--hyn-upload-accent) 2%, var(--app-surface-bg, #ffffff)) 100%
    );
    transition:
      border-color 0.2s ease,
      box-shadow 0.2s ease,
      background-color 0.2s ease;

    &:hover {
      border-color: var(--hyn-upload-accent);
      box-shadow: 0 10px 24px -18px rgba(234, 88, 12, 0.6);
    }

    &.is-dragover {
      border-color: var(--hyn-upload-accent);
      background: color-mix(in srgb, var(--hyn-upload-accent) 12%, var(--app-surface-bg, #ffffff));
      box-shadow:
        0 0 0 4px color-mix(in srgb, var(--hyn-upload-accent) 14%, transparent),
        0 14px 30px -18px rgba(234, 88, 12, 0.65);

      .hyn-upload__badge {
        transform: translateY(-3px) scale(1.04);
      }
    }
  }

  &.is-uploading :deep(.el-upload-dragger) {
    border-color: var(--hyn-upload-accent);
    cursor: progress;
  }

  &.is-failed :deep(.el-upload-dragger) {
    border-color: color-mix(in srgb, var(--el-color-danger, #f56c6c) 42%, transparent);
  }
}

.hyn-upload.is-disabled .hyn-upload__dropzone :deep(.el-upload.is-disabled .el-upload-dragger) {
  cursor: not-allowed;
  opacity: 0.62;
}

.hyn-upload__body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  transition:
    opacity 0.12s ease,
    transform 0.12s ease;

  &.is-hidden {
    pointer-events: none;
    opacity: 0;
    transform: scale(0.97);
  }
}

.hyn-upload__badge {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border: 1px solid color-mix(in srgb, var(--hyn-upload-accent) 20%, transparent);
  border-radius: 16px;
  background: linear-gradient(
    145deg,
    var(--app-surface-bg, #ffffff) 0%,
    color-mix(in srgb, var(--hyn-upload-accent) 14%, var(--app-surface-bg, #ffffff)) 100%
  );
  box-shadow: 0 8px 18px -10px rgba(234, 88, 12, 0.5);
  color: var(--hyn-upload-accent);
  font-size: 26px;
  transition: transform 0.2s ease;
}

.hyn-upload__title {
  color: var(--app-text-body, #707070);
  font-size: 14px;
  line-height: 22px;

  em {
    margin-left: 4px;
    color: var(--hyn-upload-accent-strong);
    font-style: normal;
    font-weight: 600;
    transition: color 0.18s ease;
  }

  &:hover em {
    color: var(--hyn-upload-accent);
    text-decoration-color: var(--hyn-upload-accent-bright);
    text-decoration-line: underline;
    text-underline-offset: 3px;
  }
}

.hyn-upload__hint {
  margin-top: 8px;
  padding: 0 2px;
  color: var(--app-text-muted, #909199);
  font-size: 12px;
  line-height: 20px;
}

/* 进度层和失败层都叠在拖拽框内部，旧内容先缩退，浮层约 90ms 后再浮入，避免叠影 */
.hyn-upload__overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
  padding: 20px 28px;
  border-radius: inherit;
  background: color-mix(in srgb, var(--app-surface-bg, #ffffff) 90%, transparent);
  backdrop-filter: blur(2px);
}

.hyn-upload__progress-layer {
  align-items: stretch;

  :deep(.el-progress-bar__outer) {
    background: color-mix(in srgb, var(--hyn-upload-accent) 14%, transparent);
  }

  :deep(.el-progress-bar__inner) {
    background: linear-gradient(90deg, var(--hyn-upload-accent-bright) 0%, var(--hyn-upload-accent) 100%);
  }
}

.hyn-upload__progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.hyn-upload__progress-label {
  color: var(--app-text-body, #707070);
  font-size: 13px;
}

.hyn-upload__progress-value {
  color: var(--hyn-upload-accent-deep);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.hyn-upload__progress-actions {
  display: flex;
  justify-content: flex-end;
}

.hyn-upload__error-layer {
  align-items: center;
  gap: 6px;
  text-align: center;
}

.hyn-upload__error-icon {
  color: var(--el-color-danger, #f56c6c);
  font-size: 26px;
}

.hyn-upload__error-title {
  color: var(--app-text-title, #303133);
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
}

.hyn-upload__error-message {
  display: -webkit-box;
  max-width: 100%;
  overflow: hidden;
  color: var(--app-text-body, #707070);
  font-size: 12px;
  line-height: 18px;
  word-break: break-word;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.hyn-upload__error-actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.hyn-upload__file {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 12px 12px 14px;
  border: 1px solid var(--app-surface-border, #e8e8e8);
  border-radius: var(--app-radius-base, 10px);
  background: var(--app-surface-bg, #ffffff);
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease;

  &:hover {
    border-color: var(--hyn-upload-border);
    box-shadow: 0 10px 24px -18px rgba(234, 88, 12, 0.55);
  }
}

.hyn-upload__file-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--hyn-upload-accent) 11%, var(--app-surface-bg, #ffffff));
  color: var(--hyn-upload-accent-strong);
  font-size: 20px;
}

.hyn-upload__file-info {
  flex: 1;
  min-width: 0;
}

.hyn-upload__file-name {
  overflow: hidden;
  color: var(--app-text-title, #303133);
  font-size: 14px;
  font-weight: 500;
  line-height: 22px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hyn-upload__file-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  color: var(--hyn-upload-accent);
  font-size: 12px;
  line-height: 18px;
}

.hyn-upload__file-remove {
  flex-shrink: 0;
  color: var(--app-text-muted, #909199);

  &:hover {
    background: color-mix(in srgb, var(--el-color-danger, #f56c6c) 12%, transparent);
    color: var(--el-color-danger, #f56c6c);
  }
}

/* 状态切换：只动 transform 和 opacity，旧状态 120ms 先退场，新状态 280ms 快起慢停入场 */
.hyn-upload-swap-enter-active {
  transition:
    opacity 0.28s cubic-bezier(0.32, 0.72, 0, 1),
    transform 0.28s cubic-bezier(0.32, 0.72, 0, 1);
}

.hyn-upload-swap-leave-active {
  transition:
    opacity 0.12s cubic-bezier(0.4, 0, 1, 1),
    transform 0.12s cubic-bezier(0.4, 0, 1, 1);
}

.hyn-upload-swap-enter-from {
  opacity: 0;
  transform: translateY(4px) scale(0.99);
}

.hyn-upload-swap-leave-to {
  opacity: 0;
  transform: translateY(-2px) scale(0.995);
}

/* 新状态内部元素错峰 25ms 入场，首尾帧与静止态一致 */
.hyn-upload-swap-enter-active {
  .hyn-upload__badge,
  .hyn-upload__file-icon {
    animation: hyn-upload-badge-in 0.34s cubic-bezier(0.32, 0.72, 0, 1) both;
  }

  .hyn-upload__title,
  .hyn-upload__file-info {
    animation: hyn-upload-rise-in 0.3s cubic-bezier(0.32, 0.72, 0, 1) 25ms both;
  }

  .hyn-upload__hint,
  .hyn-upload__file-remove {
    animation: hyn-upload-fade-in 0.26s ease 50ms both;
  }
}

.hyn-upload-progress-enter-active {
  transition:
    opacity 0.22s cubic-bezier(0.32, 0.72, 0, 1) 0.09s,
    transform 0.22s cubic-bezier(0.32, 0.72, 0, 1) 0.09s;
}

.hyn-upload-progress-leave-active {
  transition:
    opacity 0.12s cubic-bezier(0.4, 0, 1, 1),
    transform 0.12s cubic-bezier(0.4, 0, 1, 1);
}

.hyn-upload-progress-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.hyn-upload-progress-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@keyframes hyn-upload-badge-in {
  from {
    opacity: 0;
    transform: scale(0.88);
  }

  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes hyn-upload-rise-in {
  from {
    opacity: 0;
    transform: translateY(5px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes hyn-upload-fade-in {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

/* Reduce Motion：去掉位移和缩放，只保留约 150ms 的淡入淡出 */
@media (prefers-reduced-motion: reduce) {
  .hyn-upload__dropzone :deep(.el-upload-dragger),
  .hyn-upload__badge,
  .hyn-upload__title em,
  .hyn-upload__file {
    transition: none;
  }

  .hyn-upload__dropzone :deep(.el-upload-dragger.is-dragover) .hyn-upload__badge {
    transform: none;
  }

  .hyn-upload__body {
    transition: opacity 0.15s ease;

    &.is-hidden {
      transform: none;
    }
  }

  .hyn-upload__stage {
    transition: none;
  }

  .hyn-upload-swap-enter-active,
  .hyn-upload-swap-leave-active,
  .hyn-upload-progress-enter-active,
  .hyn-upload-progress-leave-active {
    transition: opacity 0.15s ease;
  }

  .hyn-upload-swap-enter-from,
  .hyn-upload-swap-leave-to,
  .hyn-upload-progress-enter-from,
  .hyn-upload-progress-leave-to {
    transform: none;
  }

  .hyn-upload-swap-enter-active {
    .hyn-upload__badge,
    .hyn-upload__file-icon,
    .hyn-upload__title,
    .hyn-upload__file-info,
    .hyn-upload__hint,
    .hyn-upload__file-remove {
      animation: none;
    }
  }
}
</style>
