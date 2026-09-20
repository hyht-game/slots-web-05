export function useSidebar() {
  // 只在当前页面实例内共享状态，避免同一浏览器里的多个标签页/窗口互相同步展开收起。
  const sidebarCollapsed = useState<boolean>('sidebar-collapsed', () => false)

  function toggle() {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }

  function setCollapsed(val: boolean) {
    sidebarCollapsed.value = val
  }

  return {
    sidebarCollapsed: readonly(sidebarCollapsed),
    toggle,
    setCollapsed,
  }
}
