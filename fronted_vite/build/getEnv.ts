// Read all environment variable configuration files to process.env
type Recordable<T = any> = Record<string, T>;
type ViteEnv = Recordable;

export function wrapperEnv(envConf: Recordable): ViteEnv {
  const ret: any = {};

  for (const envName of Object.keys(envConf)) {
    let realName = envConf[envName].replace(/\\n/g, "\n");
    realName = realName === "true" ? true : realName === "false" ? false : realName;
    if (envName === "VITE_PORT") realName = Number(realName);
    if (envName === "VITE_PROXY") {
      try {
        realName = JSON.parse(realName);
      } catch {
        // JSON 解析失败按原值使用
      }
    }
    ret[envName] = realName;
  }
  return ret;
}
