<template>
  <div class="hyn-doc-page">
    <header class="hyn-doc-hero">
      <div>
        <span class="hyn-doc-kicker">{{ t('hynDocs.upload.hero.kicker') }}</span>
        <h1>{{ t('hynDocs.upload.hero.title') }}</h1>
        <p>{{ t('hynDocs.upload.hero.description') }}</p>
        <div class="hyn-doc-pill-row">
          <span>{{ t('hynDocs.upload.hero.pills.singleFile') }}</span>
          <span>{{ t('hynDocs.upload.hero.pills.dragDrop') }}</span>
          <span>{{ t('hynDocs.upload.hero.pills.retry') }}</span>
          <span>{{ t('hynDocs.upload.hero.pills.formField') }}</span>
        </div>
      </div>
    </header>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.upload.live.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.upload.live.title') }}</h2>
        <p>{{ t('hynDocs.upload.live.description') }}</p>
      </div>
      <div class="hyn-doc-demo-frame">
        <div class="upload-demo">
          <HynUpload
            v-model="filePath"
            :file-type="['zip', 'rar', '7z']"
            :file-size="200"
            sub-directory="plugin"
            :upload-extra-data="uploadExtraData"
          />
          <label class="upload-demo__switch">
            <el-switch v-model="simulateError" />
            <span>{{ t('hynDocs.upload.live.simulateError') }}</span>
          </label>
          <div class="upload-demo__meta">
            <span>{{ t('hynDocs.upload.live.pathLabel') }}</span>
            <code>{{ filePath || t('hynDocs.upload.live.emptyPath') }}</code>
          </div>
        </div>
      </div>
    </section>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.upload.aiCopy.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.upload.aiCopy.title') }}</h2>
        <p>{{ t('hynDocs.upload.aiCopy.description') }}</p>
      </div>
      <doc-code-block :title="t('hynDocs.upload.aiCopy.codeTitle')" :code="t('hynDocs.upload.aiCopy.code')" />
    </section>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.upload.reference.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.upload.reference.title') }}</h2>
        <p>{{ t('hynDocs.upload.reference.description') }}</p>
      </div>
      <div class="hyn-doc-api-table" role="table" :aria-label="t('hynDocs.upload.reference.aria')">
        <div class="hyn-doc-api-table__row is-head" role="row">
          <span>{{ t('hynDocs.upload.reference.columns.field') }}</span>
          <span>{{ t('hynDocs.upload.reference.columns.type') }}</span>
          <span>{{ t('hynDocs.upload.reference.columns.description') }}</span>
        </div>
        <div v-for="item in apiRows" :key="item.name" class="hyn-doc-api-table__row" role="row">
          <code>{{ item.name }}</code>
          <span>{{ item.type }}</span>
          <p>{{ item.description }}</p>
        </div>
      </div>
    </section>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.upload.rules.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.upload.rules.title') }}</h2>
        <p>{{ t('hynDocs.upload.rules.description') }}</p>
      </div>
      <div class="hyn-doc-grid is-two">
        <article class="hyn-doc-card">
          <span class="hyn-doc-tag is-mint">{{ t('hynDocs.upload.rules.doTag') }}</span>
          <ul class="hyn-doc-check-list">
            <li v-for="item in ruleDoItems" :key="item">{{ item }}</li>
          </ul>
        </article>
        <article class="hyn-doc-card">
          <span class="hyn-doc-tag is-danger">{{ t('hynDocs.upload.rules.dontTag') }}</span>
          <ul class="hyn-doc-check-list">
            <li v-for="item in ruleDontItems" :key="item">{{ item }}</li>
          </ul>
        </article>
      </div>
    </section>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.upload.acceptance.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.upload.acceptance.title') }}</h2>
        <p>{{ t('hynDocs.upload.acceptance.description') }}</p>
      </div>
      <article class="hyn-doc-card">
        <ul class="hyn-doc-check-list">
          <li v-for="item in acceptanceItems" :key="item">{{ item }}</li>
        </ul>
      </article>
    </section>
  </div>
</template>

<script setup name="HynUploadDoc" lang="ts">
import { ElSwitch } from 'element-plus';
import { HynUpload } from '@7mrlan/hyn-ui';
import { useAppI18n } from '@/utils/i18n';
import DocCodeBlock from '../DocCodeBlock.vue';

/** 文档页 API 表格行结构。 */
interface DocApiRow {
  /** 字段或事件名。 */
  name: string;
  /** 类型签名。 */
  type: string;
  /** 字段说明。 */
  description: string;
}

const { t } = useAppI18n();
/** 实时示例绑定的持久化路径。 */
const filePath = ref('');
/** 是否打开模拟上传失败开关。 */
const simulateError = ref(false);

/** 打开模拟失败开关时把参数传给文档宿主，演示失败层、重试与重新选择。 */
const uploadExtraData = computed(() => (simulateError.value ? { simulateError: 'true' } : undefined));

/** Props、Events 与运行时宿主契约表格行。 */
const apiRows = computed<DocApiRow[]>(() => [
  { name: 'v-model', type: 'string', description: t('hynDocs.upload.reference.rows.modelValue') },
  { name: 'fileType', type: 'string[]', description: t('hynDocs.upload.reference.rows.fileType') },
  { name: 'fileSize', type: 'number', description: t('hynDocs.upload.reference.rows.fileSize') },
  { name: 'subDirectory', type: 'string', description: t('hynDocs.upload.reference.rows.subDirectory') },
  { name: 'tip', type: 'string', description: t('hynDocs.upload.reference.rows.tip') },
  { name: 'showTip', type: 'boolean', description: t('hynDocs.upload.reference.rows.showTip') },
  { name: 'disabled', type: 'boolean', description: t('hynDocs.upload.reference.rows.disabled') },
  { name: 'uploadExtraData', type: 'UploadExtraData', description: t('hynDocs.upload.reference.rows.uploadExtraData') },
  { name: 'update:modelValue', type: '(value: string) => void', description: t('hynDocs.upload.reference.rows.updateModelValue') },
  { name: 'success', type: '(payload: HynUploadResult) => void', description: t('hynDocs.upload.reference.rows.success') },
  { name: 'remove', type: '(storedPath: string) => void', description: t('hynDocs.upload.reference.rows.remove') },
  { name: 'uploadFile', type: '(options) => Promise<HynUploadResponse>', description: t('hynDocs.upload.reference.rows.uploadFile') }
]);

/** Do 清单。 */
const ruleDoItems = computed<string[]>(() => [
  t('hynDocs.upload.rules.doItems.singleFile'),
  t('hynDocs.upload.rules.doItems.pluginConfig'),
  t('hynDocs.upload.rules.doItems.formField'),
  t('hynDocs.upload.rules.doItems.events')
]);

/** Don’t 清单。 */
const ruleDontItems = computed<string[]>(() => [
  t('hynDocs.upload.rules.dontItems.multiFile'),
  t('hynDocs.upload.rules.dontItems.manualRequest'),
  t('hynDocs.upload.rules.dontItems.metadata'),
  t('hynDocs.upload.rules.dontItems.globalHeaders')
]);

/** 验收清单。 */
const acceptanceItems = computed<string[]>(() => [
  t('hynDocs.upload.acceptance.items.upload'),
  t('hynDocs.upload.acceptance.items.cancel'),
  t('hynDocs.upload.acceptance.items.error'),
  t('hynDocs.upload.acceptance.items.retry'),
  t('hynDocs.upload.acceptance.items.remove'),
  t('hynDocs.upload.acceptance.items.disabled'),
  t('hynDocs.upload.acceptance.items.reduceMotion')
]);
</script>

<style scoped lang="scss">
.upload-demo {
  display: grid;
  gap: 12px;
  width: 100%;
  max-width: 520px;
}

.upload-demo__switch {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--app-text-muted, #909199);
  font-size: 13px;
}

.upload-demo__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--app-text-muted, #909199);
  font-size: 12px;

  code {
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--el-fill-color-light, #f5f7fa);
    color: var(--app-text-title, #303133);
    word-break: break-all;
  }
}
</style>
