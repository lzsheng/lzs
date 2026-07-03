/**
 * 项目公共 browserslist 配置（复现版本 —— 未修复前的写法）
 * 与真实项目 new-luna-tamp/config/browserslist.js 的原始版本完全一致：
 * 导出一个共享的数组常量，而不是每次调用都返回新数组的工厂函数。
 * 这个共享引用会被 rsbuild.config.ts 中的多处消费者（overrideBrowserslist /
 * lightningcssLoader.targets / postcss autoprefixer）同时持有。
 */
module.exports = [
    'iOS >= 9',
    'Android >= 4.4',
    'last 2 versions',
    '> 0.2%',
    'not dead',
];
