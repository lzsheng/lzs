import React, { useState } from 'react';
import { Modal, Toast, Flex } from 'antd-mobile-v2';
import './App.scss';

const App: React.FC = () => {
    const [modalVisible, setModalVisible] = useState(false);

    const showToast = () => {
        Toast.info('这是一条提示信息', 2);
    };

    return (
        <div className="app-container">
            <div className="app-header">
                <h1 className="app-title">Demo App</h1>
                <p className="app-subtitle">rsbuild lightningcss minimizer bug reproduction</p>
            </div>

            <div className="app-body">
                {/* Flex 布局 — antd-mobile-v2 组件，其 CSS 包含大量 -webkit-* 前缀 */}
                <Flex className="action-bar" justify="around">
                    <Flex.Item>
                        <button
                            className="btn btn-primary"
                            onClick={() => setModalVisible(true)}
                        >
                            打开 Modal
                        </button>
                    </Flex.Item>
                    <Flex.Item>
                        <button className="btn btn-secondary" onClick={showToast}>
                            显示 Toast
                        </button>
                    </Flex.Item>
                </Flex>

                {/* 卡片列表 */}
                <div className="card-list">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="card">
                            <div className="card-icon" />
                            <div className="card-content">
                                <div className="card-title">卡片标题 {i}</div>
                                <div className="card-desc">这是卡片的描述信息，用于测试 CSS 样式是否正确。</div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* 固定底部按钮 — position:fixed + top/right/bottom/left，测试是否被合并为 inset */}
                <div className="fixed-bar">
                    <button className="btn btn-full" onClick={showToast}>
                        底部操作按钮
                    </button>
                </div>
            </div>

            {/* Modal — antd-mobile-v2，CSS 中有 -webkit-transform: translateZ(1px) */}
            <Modal
                visible={modalVisible}
                transparent
                title="提示"
                onClose={() => setModalVisible(false)}
                footer={[
                    { text: '取消', onPress: () => setModalVisible(false) },
                    { text: '确认', onPress: () => setModalVisible(false) },
                ]}
            >
                <p>这是 Modal 的内容，antd-mobile-v2 的 Modal CSS 包含 -webkit-transform。</p>
            </Modal>
        </div>
    );
};

export default App;
