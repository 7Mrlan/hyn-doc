import type { UploadExtraData } from '../types';

/**
 * HYN 上传组件 props。
 *
 * @remarks
 * 组件通过运行时 `uploadFile` 上传单个文件，表单值保存宿主返回的持久化路径，便于接口回传和后续下载。
 */
export interface HynUploadProps {
  /** 已上传文件的持久化路径，空字符串表示未上传 */
  modelValue?: string;
  /** 允许的文件后缀（可带点或不带点），传空数组表示不限制格式；不支持 `image/*` 这类 MIME 通配符 */
  fileType?: string[];
  /** 单个文件大小上限，单位 MB，0 表示不限制 */
  fileSize?: number;
  /** 上传接口的子目录参数，后端按子目录分目录存放；不传时使用宿主默认目录 */
  subDirectory?: string;
  /** 自定义提示文案；传入后覆盖按格式和大小自动生成的提示 */
  tip?: string;
  /** 是否显示提示文案 */
  showTip?: boolean;
  /** 是否禁用组件（仅查看已上传文件） */
  disabled?: boolean;
  /** 上传附加查询参数，统一转成字符串放到 query 中 */
  uploadExtraData?: UploadExtraData;
}

/** 上传成功后回传给父组件的结果。 */
export interface HynUploadResult {
  /** 文件展示名，取持久化路径最后一段 */
  fileName: string;
  /** 宿主返回的持久化路径 */
  storedPath: string;
  /** 宿主返回的访问地址，可能为空 */
  url: string;
}

/** HYN 上传组件事件。 */
export interface HynUploadEmits {
  /** 上传或删除后回传最新持久化路径 */
  'update:modelValue': [value: string];
  /** 上传成功时通知父组件，可据此刷新列表或绑定记录 */
  success: [payload: HynUploadResult];
  /** 删除已上传文件时通知父组件 */
  remove: [storedPath: string];
}
