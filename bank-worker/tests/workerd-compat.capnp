using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services = [
 (name = "before", worker = (modules = [(name = "test.mjs",esModule=embed "workerd-compat-test.mjs"),(name="alfred-worker.mjs",esModule=embed "../worker.mjs")],compatibilityDate="2026-03-01",globalOutbound="oldStub",bindings=[(name="ENABLED",text="no"),(name="STUB",service="oldStub")])),
 (name = "after", worker = (modules = [(name = "test.mjs",esModule=embed "workerd-compat-test.mjs"),(name="alfred-worker.mjs",esModule=embed "../worker.mjs")],compatibilityDate="2026-03-01",compatibilityFlags=["fetch_redirect_error"],globalOutbound="newStub",bindings=[(name="ENABLED",text="yes"),(name="STUB",service="newStub")])),
 (name = "oldStub",worker=(modules=[(name="mock.mjs",esModule=embed "workerd-compat-mock.mjs")],compatibilityDate="2026-03-01")),
 (name = "newStub",worker=(modules=[(name="mock.mjs",esModule=embed "workerd-compat-mock.mjs")],compatibilityDate="2026-03-01"))]);
