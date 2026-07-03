import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginSass } from '@rsbuild/plugin-sass';

// 复现点：通过 require 引入 browserslist 数组。
// 关键发现：rsbuild.config.ts 由 jiti 加载（用于 TS/ESM 互操作），
// jiti 对 require() 引入的 CJS 模块导出值会做 Proxy 包装（用于实现懒加载/循环依赖处理等特性）。
// 也就是说这里的 browserslist 实际上是一个 Proxy(Array)，不是原生 Array。
// 而在 rsbuild.config.ts 文件内部直接写字面量数组则是原生 Array，不会被 jiti 包装。
// Lightning CSS 的 native binding（Rust 侧 N-API）在识别 targets 数组类型时，
// 对 Proxy 包装的数组识别失败/行为异常，导致 targets 被当作无效输入，
// 从而 fallback 到「无浏览器约束」的现代化处理——这才是本 issue 的真正根因。
const browserslist = require('./config/browserslist');


// ！！！当改成使用字面量的时候，打包是正常的
// const browserslist = [
//     'iOS >= 9',
//     'Android >= 4.4',
//     'last 2 versions',
//     '> 0.2%',
//     'not dead',
// ];

export default defineConfig({
    plugins: [
        pluginReact(),
        pluginSass(),
    ],
    output: {
        polyfill: 'entry',
        overrideBrowserslist: browserslist,
    },
    tools: {
        // 复现点：这里直接复用顶层的 browserslist 数组引用（而不是字面量拷贝）。
        // 与 output.overrideBrowserslist / postcss autoprefixer 共享同一个数组对象。
        lightningcssLoader: {
            targets: browserslist,
        },
        postcss: (opts) => {
            const flexFixes = require('postcss-flexbugs-fixes');
            const autoprefixer = require('postcss-preset-env-v10')({
                browsers: browserslist,
            });
            const viewportPlugin = require('postcss-pxtorem-v6')({
                rootValue: 75,
                propList: ['*'],
                exclude: /node_modules/i,
            });
            const normalize = require('postcss-normalize-v10')();

            // @ts-ignore
            opts.postcssOptions.plugins.push(flexFixes);
            // @ts-ignore
            opts.postcssOptions.plugins.push(autoprefixer);
            // @ts-ignore
            opts.postcssOptions.plugins.push(viewportPlugin);
            // @ts-ignore
            opts.postcssOptions.plugins.push(normalize);
        },
    },
    source: {
        transformImport: [
            {
                libraryName: 'antd-mobile-v2',
                libraryDirectory: 'es',
                style: 'css',
            },
        ],
        include: [
            { and: [/[\\/]node_modules[\\/]/, { not: /[\\/]core-js[\\/]/ }] },
            { and: [/\.(?:js|mjs)$/, { not: /[\\/]node_modules[\\/]/ }] },
        ],
    },
});
