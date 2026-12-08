<template>
  <div class="hyn-doc-page">
    <header class="hyn-doc-hero">
      <div>
        <span class="hyn-doc-kicker">{{ t('hynDocs.crudPage.hero.kicker') }}</span>
        <h1>{{ t('hynDocs.crudPage.hero.title') }}</h1>
        <p>{{ t('hynDocs.crudPage.hero.description') }}</p>
        <div class="hyn-doc-pill-row">
          <span>{{ t('hynDocs.crudPage.hero.pills.schema') }}</span>
          <span>{{ t('hynDocs.crudPage.hero.pills.actions') }}</span>
          <span>{{ t('hynDocs.crudPage.hero.pills.slots') }}</span>
        </div>
      </div>
    </header>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.crudPage.scope.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.crudPage.scope.title') }}</h2>
        <p>{{ t('hynDocs.crudPage.scope.description') }}</p>
      </div>
      <div class="hyn-doc-grid is-two">
        <article class="hyn-doc-card">
          <span class="hyn-doc-tag is-mint">{{ t('hynDocs.crudPage.scope.useTag') }}</span>
          <ul class="hyn-doc-check-list">
            <li v-for="item in useItems" :key="item">{{ item }}</li>
          </ul>
        </article>
        <article class="hyn-doc-card">
          <span class="hyn-doc-tag is-danger">{{ t('hynDocs.crudPage.scope.avoidTag') }}</span>
          <ul class="hyn-doc-check-list">
            <li v-for="item in avoidItems" :key="item">{{ item }}</li>
          </ul>
        </article>
      </div>
      <p class="hyn-doc-muted">{{ t('hynDocs.crudPage.scope.note') }}</p>
    </section>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.crudPage.schema.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.crudPage.schema.title') }}</h2>
        <p>{{ t('hynDocs.crudPage.schema.description') }}</p>
      </div>
      <doc-code-block :title="t('hynDocs.crudPage.schema.codeTitle')" :code="t('hynDocs.crudPage.schema.code')" />
    </section>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.crudPage.menu.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.crudPage.menu.title') }}</h2>
        <p>{{ t('hynDocs.crudPage.menu.description') }}</p>
      </div>
      <doc-code-block :title="t('hynDocs.crudPage.menu.codeTitle')" :code="t('hynDocs.crudPage.menu.code')" />
    </section>

    <section class="hyn-doc-section">
      <div class="hyn-doc-section__heading">
        <span class="hyn-doc-kicker">{{ t('hynDocs.crudPage.rules.kicker') }}</span>
        <h2 data-doc-heading>{{ t('hynDocs.crudPage.rules.title') }}</h2>
        <p>{{ t('hynDocs.crudPage.rules.description') }}</p>
      </div>
      <div class="hyn-doc-grid is-two">
        <article class="hyn-doc-card">
          <span class="hyn-doc-tag is-mint">{{ t('hynDocs.crudPage.rules.doTag') }}</span>
          <ul class="hyn-doc-check-list">
            <li v-for="item in doItems" :key="item">{{ item }}</li>
          </ul>
        </article>
        <article class="hyn-doc-card">
          <span class="hyn-doc-tag is-danger">{{ t('hynDocs.crudPage.rules.dontTag') }}</span>
          <ul class="hyn-doc-check-list">
            <li v-for="item in dontItems" :key="item">{{ item }}</li>
          </ul>
        </article>
      </div>
    </section>
  </div>
</template>

<script setup name="HynCrudPageDoc" lang="ts">
import DocCodeBlock from '../DocCodeBlock.vue';
import { useAppI18n } from '@/utils/i18n';

const { t } = useAppI18n();

/** 适用场景只保留标准六端点和平铺表格，避免把组件当成万能后台页模板。 */
const useItems = computed(() => [
  t('hynDocs.crudPage.scope.use1'),
  t('hynDocs.crudPage.scope.use2'),
  t('hynDocs.crudPage.scope.use3')
]);

/** 不适用场景必须写清，尤其是树表、主从和整页布局定制。 */
const avoidItems = computed(() => [
  t('hynDocs.crudPage.scope.avoid1'),
  t('hynDocs.crudPage.scope.avoid2'),
  t('hynDocs.crudPage.scope.avoid3')
]);

/** Do 清单对应 plus-ui 的 schema 与脚本校验，不写空泛最佳实践。 */
const doItems = computed(() => [
  t('hynDocs.crudPage.rules.do1'),
  t('hynDocs.crudPage.rules.do2'),
  t('hynDocs.crudPage.rules.do3')
]);

/** Don't 清单对应最容易让 AI 退回手写页面的写法。 */
const dontItems = computed(() => [
  t('hynDocs.crudPage.rules.dont1'),
  t('hynDocs.crudPage.rules.dont2'),
  t('hynDocs.crudPage.rules.dont3')
]);
</script>
