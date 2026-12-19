<template>
  <div class="hyn-upload" :class="{ 'is-disabled': disabled }">
    <!-- 同一个外框在空闲、上传中、失败和已上传之间原地变形，供 View Transitions API 按名称捕获共享元素 -->
    <div class="hyn-upload__frame" :class="`is-${stage}`" :style="{ viewTransitionName: frameName }">
      <template v-if="hasFile">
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
      </template>

      <el-upload
        v-else
        ref="uploadRef"
        drag
        class="hyn-upload__dropzone"
        :accept="accept"
        :show-file-list="false"
        :disabled="uploading || disabled || hasError"
        :before-upload="handleBeforeUpload"
        :http-request="handleHttpRequest"
      >
        <div v-if="uploading" class="hyn-upload__progress-layer">
          <div class="hyn-upload__progress-head">
            <span class="hyn-upload__progress-label">{{ t('app.hynUpload.uploading') }}</span>
            <span class="hyn-upload__progress-value">{{ progress }}%</span>
          </div>
          <el-progress :percentage="progress" :show-text="false" :stroke-width="6" />
          <div class="hyn-upload__progress-actions">
            <el-button size="small" @click.stop="handleCancel">{{ t('app.hynUpload.cancel') }}</el-button>
          </div>
        </div>
        <div v-else-if="hasError" class="hyn-upload__error-layer" role="alert">
          <el-icon class="hyn-upload__error-icon"><WarningFilled /></el-icon>
          <div class="hyn-upload__error-title">{{ t('app.hynUpload.errorTitle') }}</div>
          <div class="hyn-upload__error-message" :title="errorMessage">{{ errorMessage }}</div>
          <div class="hyn-upload__error-actions">
            <el-button type="primary" size="small" @click.stop="handleRetry">{{ t('app.hynUpload.retry') }}</el-button>
            <el-button size="small" @click.stop="handleReselect">{{ t('app.hynUpload.reselect') }}</el-button>
          </div>
        </div>
        <div v-else class="hyn-upload__body">
          <div class="hyn-upload__badge">
            <el-icon><UploadFilled /></el-icon>
          </div>
          <div class="hyn-upload__title">
            <span>{{ t('app.hynUpload.dragText') }}</span>
            <em>{{ t('app.hynUpload.chooseFile') }}</em>
          </div>
        </div>
      </el-upload>
    </div>
    <div v-if="showTip && resolvedTip && !hasFile" class="hyn-upload__hint">{{ resolvedTip }}</div>
  </div>
</template>

<script lang="ts">
/** 全页面只注入一次的共享过渡样式：关闭根节点动画，并提供所有实例共用的淡入淡出关键帧。 */
let sharedTransitionStyle: HTMLStyleElement | null = null;

/** 首次使用共享元素过渡时注入根节点规则和共享关键帧，全页面只执行一次。 */
function ensureSharedTransitionStyle(): void {
  if (sharedTransitionStyle || typeof document === 'undefined') {
    return;
  }
  sharedTransitionStyle = document.createElement('style');
  sharedTransitionStyle.dataset.hynUploadShared = 'true';
  sharedTransitionStyle.textContent = `
::view-transition-old(root),
::view-transition-new(root) {
  animation: none;
}
@keyframes hyn-upload-vt-out {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}
@keyframes hyn-upload-vt-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}`;
  document.head.appendChild(sharedTransitionStyle);
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue';
import { ElButton, ElIcon, ElProgress, ElTooltip, ElUpload } from 'element-plus';
import type { UploadInstance, UploadRawFile, UploadRequestOptions } from 'element-plus';
import { CircleCheckFilled, Delete, Document, UploadFilled, WarningFilled } from '@element-plus/icons-vue';
import { useHynI18n, useHynRuntime } from '@7mrlan/hyn-ui/runtime';
import type { HynUploadEmits, HynUploadProps } from './types';

/**
 * HYN 上传组件
 * 说明：通过运行时 uploadFile 上传单个文件，同一个外框在空闲、上传中、失败和已上传之间原地变形；
 *      状态变更放进 View Transitions API 回调里执行，旧快照在新 DOM 写入前捕获，新快照在 nextTick 后捕获。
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
const uploading = ref(false);
const progress = ref(0);
/** 当前进行中的请求控制器，取消上传和组件卸载时都需要中止它 */
const abortControllerRef = shallowRef<AbortController | null>(null);
/** 上传失败时保留原始文件，重试时不用让用户重新选一遍 */
const failedFile = shallowRef<UploadRawFile | null>(null);
/** 失败原因，非空即进入框内失败态 */
const errorMessage = ref('');

/** 每个实例独立命名，页面存在多个上传组件时共享元素过渡互不干扰。 */
const frameName = `hyn-upload-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
/** 当前实例插入的 view-transition 样式，卸载时移除。 */
let transitionStyle: HTMLStyleElement | null = null;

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

/** 当前展示状态，用于选择外框样式 */
const stage = computed(() => {
  if (hasFile.value) {
    return 'file';
  }
  if (uploading.value) {
    return 'uploading';
  }
  return hasError.value ? 'error' : 'idle';
});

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

/**
 * 注入当前实例的 view-transition 样式
 * 说明：新旧快照用 plus-lighter 线性互补淡入淡出，外框始终保持不透明；减少动态效果时去掉几何变形只保留 150ms 淡入淡出。
 */
function ensureTransitionStyle(): void {
  if (transitionStyle || typeof document === 'undefined') {
    return;
  }
  ensureSharedTransitionStyle();
  transitionStyle = document.createElement('style');
  transitionStyle.dataset.hynUpload = frameName;
  transitionStyle.textContent = `
::view-transition-group(${frameName}) {
  animation-duration: 0.32s;
  animation-timing-function: cubic-bezier(0.32, 0.72, 0, 1);
}
::view-transition-image-pair(${frameName}) {
  isolation: isolate;
}
::view-transition-old(${frameName}) {
  animation: hyn-upload-vt-out 0.32s cubic-bezier(0.32, 0.72, 0, 1) both;
  mix-blend-mode: plus-lighter;
}
::view-transition-new(${frameName}) {
  animation: hyn-upload-vt-in 0.32s cubic-bezier(0.32, 0.72, 0, 1) both;
  mix-blend-mode: plus-lighter;
}
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(${frameName}) {
    animation: none;
  }
  ::view-transition-old(${frameName}),
  ::view-transition-new(${frameName}) {
    animation-duration: 0.15s;
    animation-timing-function: ease;
  }
}`;
  document.head.appendChild(transitionStyle);
}

/**
 * 用 View Transitions API 包住状态变更
 * 说明：浏览器在调用时捕获旧快照，update 内同步修改响应式数据，nextTick 后 DOM 已是最新状态再捕获新快照。
 */
function withViewTransition(update: () => void): void {
  if (typeof document.startViewTransition !== 'function') {
    update();
    return;
  }
  ensureTransitionStyle();
  const transition = document.startViewTransition(() => {
    update();
    return nextTick();
  });
  transition.updateCallbackDone.catch(error => {
    console.error('[HynUpload] view transition update failed', error);
  });
  transition.finished.catch(() => {
    // 过渡被新切换打断或被浏览器跳过时不视为业务异常。
  });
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
    const isLt = file.size / 1024 / 1024 <= props.fileSize;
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
  // View Transitions 回调异步执行，先同步挂上请求控制器挡住同帧重复点击和重试。
  if (abortControllerRef.value) {
    return;
  }
  const controller = new AbortController();
  abortControllerRef.value = controller;

  withViewTransition(() => {
    errorMessage.value = '';
    failedFile.value = null;
    uploading.value = true;
    progress.value = 0;
  });

  void runtime
    .uploadFile({
      file,
      query: buildUploadQuery(),
      signal: controller.signal,
      onProgress: percent => {
        if (abortControllerRef.value !== controller) {
          return;
        }
        // 传输阶段封顶 99，成功后直接切换到文件卡片，进度不再回落展示。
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
    withViewTransition(() => {
      failedFile.value = null;
      errorMessage.value = '';
      resetUploadState();
      emit('update:modelValue', path);
      emit('success', { fileName: getFileName(path), storedPath: path, url: result.url || '' });
    });
  } catch (error) {
    handleUploadError(error, file);
  }
}

/** 上传失败：保留原文件，在拖拽框内展示失败原因和重试入口 */
function handleUploadError(error: unknown, file: UploadRawFile): void {
  withViewTransition(() => {
    resetUploadState();
    failedFile.value = file;
    errorMessage.value = formatUploadErrorMessage(error);
  });
}

/** 中止当前进行中的上传请求，不清空界面状态。 */
function abortActiveRequest(): void {
  const controller = abortControllerRef.value;
  abortControllerRef.value = null;
  controller?.abort();
}

/** 取消上传：中止请求并回到可重新选择文件的状态 */
function handleCancel(): void {
  abortActiveRequest();
  withViewTransition(() => {
    failedFile.value = null;
    errorMessage.value = '';
    resetUploadState();
  });
}

/** 重试上传：直接复用失败文件重新发起请求 */
function handleRetry(): void {
  const file = failedFile.value;
  if (!file || abortControllerRef.value) {
    return;
  }
  beginUpload(file);
}

/** 放弃失败文件，回到初始拖拽框重新选择 */
function handleReselect(): void {
  withViewTransition(() => {
    failedFile.value = null;
    errorMessage.value = '';
    resetUploadState();
  });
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
  withViewTransition(() => {
    resetUploadState();
    emit('update:modelValue', '');
    emit('remove', removedPath);
  });
}

watch(
  () => props.modelValue,
  () => {
    if (!uploading.value && !errorMessage.value && !failedFile.value) {
      return;
    }
    abortActiveRequest();
    withViewTransition(() => {
      failedFile.value = null;
      errorMessage.value = '';
      resetUploadState();
    });
  }
);

onBeforeUnmount(() => {
  abortActiveRequest();
  transitionStyle?.remove();
  transitionStyle = null;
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

/* 同一个外框承载全部状态：拖拽时全宽展开，上传完成后按内容收紧为紧凑文件卡片 */
.hyn-upload__frame {
  box-sizing: border-box;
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

  &:not(.is-file) {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 176px;
    overflow: hidden;

    &:hover {
      border-color: var(--hyn-upload-accent);
      box-shadow: 0 10px 24px -18px rgba(234, 88, 12, 0.6);
    }
  }

  &.is-uploading {
    border-color: var(--hyn-upload-accent);
  }

  &.is-error {
    border-color: color-mix(in srgb, var(--el-color-danger, #f56c6c) 42%, transparent);
  }

  &.is-file {
    display: flex;
    align-items: center;
    gap: 12px;
    width: fit-content;
    min-width: min(100%, 260px);
    max-width: 100%;
    padding: 12px 12px 12px 14px;
    border: 1px solid var(--app-surface-border, #e8e8e8);
    background: var(--app-surface-bg, #ffffff);

    &:hover {
      border-color: var(--hyn-upload-border);
      box-shadow: 0 10px 24px -18px rgba(234, 88, 12, 0.55);
    }
  }
}

.hyn-upload.is-disabled .hyn-upload__frame {
  cursor: not-allowed;

  &:not(.is-file) {
    opacity: 0.62;
  }
}

.hyn-upload__dropzone {
  display: block;
  width: 100%;

  :deep(.el-upload) {
    display: block;
    width: 100%;
  }

  :deep(.el-upload-dragger) {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    min-height: 174px;
    padding: 24px 20px;
    border: 0;
    border-radius: 0;
    background: transparent;

    &:hover {
      border-color: transparent;
    }

    &.is-dragover {
      border-radius: calc(var(--app-radius-base, 10px) - 1px);
      background: color-mix(in srgb, var(--hyn-upload-accent) 12%, var(--app-surface-bg, #ffffff));
      box-shadow: 0 0 0 1.5px var(--hyn-upload-accent) inset;

      .hyn-upload__badge {
        transform: translateY(-3px) scale(1.04);
      }
    }
  }
}

.hyn-upload__body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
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

.hyn-upload__progress-layer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;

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
  display: flex;
  flex-direction: column;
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
  flex: 0 1 auto;
  min-width: 0;
  max-width: 320px;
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

@media (prefers-reduced-motion: reduce) {
  .hyn-upload__frame,
  .hyn-upload__badge,
  .hyn-upload__title em {
    transition: none;
  }
}
</style>
