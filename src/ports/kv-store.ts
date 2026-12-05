/**
 * 键值存储端口：定时器表、项目默认运行参数等小状态（宿主 storageDomain）。
 * 业务事实走 EventLog，不走这里。
 */
export interface KvStore {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
}
