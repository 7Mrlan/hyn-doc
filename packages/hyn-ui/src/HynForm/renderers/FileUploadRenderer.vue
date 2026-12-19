<template>
  <HynUpload
    v-if="useSingleUpload"
    v-model="singleModelValue"
    :file-type="fileField.fileType"
    :file-size="fileField.fileSize ?? 5"
    :sub-directory="fileField.subDirectory"
    :tip="fileField.tip"
    :show-tip="fileField.showTip"
    :disabled="disabled"
    :upload-extra-data="fileField.uploadExtraData"
  />
  <component
    :is="FileUpload"
    v-else
    v-model="modelValue"
    :limit="fileField.limit || 1"
    :file-size="fileField.fileSize || 5"
    :file-type="fileField.fileType"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { getHynHostComponent } from '@7mrlan/hyn-ui/runtime';
import HynUpload from '../../HynUpload/index.vue';
import type { HynFormFileUploadField, HynFormModel, HynFormRendererProps } from '../types';
import { getFormFieldValue, setFormFieldValue } from '../utils';

const props = defineProps<HynFormRendererProps>();
const FileUpload = getHynHostComponent('fileUpload');

// 将通用 HYN 字段收敛为当前渲染器的字段契约，避免模板读取不属于该控件的配置。
const fileField = computed(() => props.field as HynFormFileUploadField<HynFormModel>);

// 单文件走 HynUpload；多文件附件继续交给宿主上传组件保持数组能力。
const useSingleUpload = computed(() => !fileField.value.limit || fileField.value.limit <= 1);

// 渲染器和 HYN 表单 model 的 v-model 桥接点，Element Plus 写回必须落到 field.key 对应字段。
const modelValue = computed<unknown>({
  get: () => getFormFieldValue(props.model, props.field),
  set: value => {
    setFormFieldValue(props.model, props.field, value);
  }
});

// HynUpload 只接受单个持久化路径字符串，把历史数组模型收敛为首项，避免类型告警。
const singleModelValue = computed<string>({
  get: () => {
    const value = modelValue.value;
    if (Array.isArray(value)) {
      return typeof value[0] === 'string' ? value[0] : '';
    }
    if (typeof value === 'string') {
      return value;
    }
    // 兼容历史对象模型 { name, url }，HynUpload 只展示其中可用的路径字段。
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      return typeof record.url === 'string' ? record.url : typeof record.name === 'string' ? record.name : '';
    }
    return '';
  },
  set: value => {
    modelValue.value = value;
  }
});
</script>
