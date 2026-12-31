using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services = [
 (name="receipt-test",worker=(modules=[(name="test.mjs",esModule=embed "workerd-compat-test.mjs")],compatibilityDate="2026-12-30",bindings=[(name="RELAY",service="relay")])),
 (name="relay",worker=(modules=[(name="worker.mjs",esModule=embed "../worker.mjs")],compatibilityDate="2026-12-30",durableObjectNamespaces=[(className="EncryptedRelay",uniqueKey="alfred-0151-fictitious-local-runtime-only",enableSql=true)],durableObjectStorage=(inMemory=void),bindings=[(name="SITE_SECRET",text="SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS"),(name="RELAY",durableObjectNamespace=(className="EncryptedRelay"))]))
]);
