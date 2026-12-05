import React from 'react';
import {
  Home,
  Library,
  Clapperboard,
  Headphones,
  Mic,
  BookOpen,
  Layers,
  Sprout,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export default function Sidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  hasActiveVideo,
  dueReviewCount,
  vocabCount,
}) {
  const sections = [
    {
      label: 'PHÒNG CHIẾU',
      items: [
        { id: 'home', label: 'Trang chủ', icon: Home },
        { id: 'library', label: 'Thư viện của chị', icon: Library },
      ],
    },
    {
      label: 'LUYỆN KỸ NĂNG',
      items: [
        { id: 'theater', label: 'Rạp Song Ngữ', icon: Clapperboard, badge: hasActiveVideo ? 'Đang mở' : null },
        { id: 'dictation', label: 'Nghe chép', icon: Headphones },
        { id: 'shadowing', label: 'Nhại giọng', icon: Mic },
      ],
    },
    {
      label: 'KHO TỪ VỰNG',
      items: [
        { id: 'vocab', label: 'Sổ từ vựng', icon: BookOpen, count: vocabCount },
        { id: 'review', label: 'Flashcard SRS', icon: Layers, highlightCount: dueReviewCount },
        { id: 'garden', label: 'Word Garden', icon: Sprout },
      ],
    },
  ];

  return (
    <aside
      style={{
        backgroundColor: 'var(--bg-blush)',
        borderColor: 'var(--border-subtle)',
      }}
      className={`hidden md:flex flex-col shrink-0 m-3 mr-0 rounded-[32px] border shadow-[0_14px_34px_rgba(74,53,58,0.1)] transition-all duration-200 ${
        collapsed ? 'w-[78px]' : 'w-[244px]'
      }`}
    >
      {/* Brand header */}
      <div className="h-20 px-4 flex items-center justify-between">
        <button
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div
            style={{ backgroundColor: 'var(--bg-sage)' }}
            className="w-10 h-10 rounded-full flex items-center justify-center font-display-soft font-bold text-sm shadow-inner"
          >
            4Y
          </div>
          {!collapsed && (
            <div>
              <div className="font-display-soft font-bold text-lg tracking-tight leading-none">
                4You <span className="font-normal opacity-75">studio</span>
              </div>
              <div className="text-[10px] font-editorial-mono uppercase tracking-widest opacity-55 mt-1">
                .english cinema.
              </div>
            </div>
          )}
        </button>

        <button
          onClick={onToggleCollapse}
          style={{ backgroundColor: 'var(--bg-pill)' }}
          className="w-7 h-7 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 shadow-sm transition cursor-pointer"
          title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Nav sections */}
      <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-5">
        {sections.map((section) => (
          <div key={section.label}>
            {!collapsed && (
              <div className="px-3 mb-2 text-[10px] font-editorial-mono font-bold tracking-widest uppercase opacity-75">
                {section.label}
              </div>
            )}
            <div className="space-y-1.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectTab(item.id)}
                    title={collapsed ? item.label : undefined}
                    style={
                      isActive
                        ? { backgroundColor: 'var(--bg-pill)', boxShadow: 'var(--shadow-pill)' }
                        : undefined
                    }
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-sm transition cursor-pointer ${
                      isActive
                        ? 'font-bold opacity-100'
                        : 'font-semibold opacity-85 hover:opacity-100 hover:bg-white/40'
                    }`}
                  >
                    <Icon
                      className="w-4 h-4 shrink-0"
                      style={isActive ? { color: 'var(--accent-rose)' } : undefined}
                    />
                    {!collapsed && (
                      <>
                        <span className="truncate flex-1 text-left">{item.label}</span>
                        {item.highlightCount > 0 && (
                          <span
                            style={{ backgroundColor: 'var(--accent-rose)', color: '#fff' }}
                            className="px-2 py-0.5 text-[10px] font-mono-num rounded-full"
                          >
                            {item.highlightCount}
                          </span>
                        )}
                        {!item.highlightCount && item.count > 0 && (
                          <span className="text-[11px] font-mono-num opacity-55">{item.count}</span>
                        )}
                        {item.badge && (
                          <span
                            style={{ backgroundColor: 'var(--accent-rose)' }}
                            className="w-2 h-2 rounded-full animate-pulse"
                          />
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom pastel tip */}
      {!collapsed && (
        <div
          style={{ backgroundColor: 'var(--bg-sage)' }}
          className="m-3 p-3.5 rounded-[22px] text-[11px] leading-relaxed font-editorial-mono font-semibold"
        >
          Phím tắt: <span className="font-bold">R</span> nghe lại •{' '}
          <span className="font-bold">←/→</span> đổi câu
        </div>
      )}
    </aside>
  );
}
