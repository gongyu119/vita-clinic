# VITA CLINIC 我的随访（Java + MySQL）

面向用户的个人问诊 / 智能问答历史，数据保存在 phpStudy 的 MySQL 中。

## 1. 启动 MySQL（phpStudy）

1. 打开 **phpStudy**
2. 启动 **MySQL**（端口一般是 3306）

## 2. Navicat 连接并看库

1. 打开 **Navicat Premium**
2. 新建连接 → MySQL
   - 主机：`127.0.0.1`
   - 端口：`3306`
   - 用户名：`root`
   - 密码：`root`（与 phpStudy 一致）
3. 测试连接成功后打开
4. 应能看到数据库 **`vita_clinic`**
5. 启动本后端一次后，刷新可见表：
   - `users`
   - `followup_records`

## 3. 启动后端

先停掉旧的 8080 进程，再执行：

```powershell
cd "C:\Users\gongyu\Desktop\医疗数字人"
D:\Tools\apache-maven-3.9.16\bin\mvn.cmd -f ticket-server\pom.xml spring-boot:run
```

## 演示账号

- 账号：`patient`
- 密码：`123456`

## 接口

| 方法   | 路径                  | 说明                           |
| ------ | --------------------- | ------------------------------ |
| POST   | `/api/auth/login`     | 登录                           |
| GET    | `/api/followups`      | 分页列表（时间/编号/标题搜索） |
| GET    | `/api/followups/{id}` | 详情                           |
| DELETE | `/api/followups/{id}` | 删除                           |
| POST   | `/api/followups/sync` | 问诊会话同步                   |

重启 Java 后，问诊同步过的数据仍在 Navicat 里能看到。
