import type { FC, ReactNode } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Html } from "../Html";

type Props = { t: (key: string) => string };

const overviewExample = `use alias
use comment
alias Sensor d0

var temperature = Sensor.Temperature
var target = 293.15

if temperature < target {
  d1.On = true
} else {
  d1.On = false
}

yield`;

const directivesExample = `use alias comment defines

const target = 293.15
# Temperature sensor
alias Sensor d0
var temperature = Sensor.Temperature # Current value`;

const directivesOutput = `# Device connections:
# d0: Sensor
define target 293.15
# Temperature sensor
alias Sensor d0
l r0 Sensor Temperature # Current value`;

const variablesExample = `var pressure = d0.Pressure
var result = pressure * 10 + 2
var fixed in r5 = 42
var empty

result += 1
result--
var hash = HASH("Furnace")`;

const valuesExample = `var hexMask = $FF
var binaryMask = %1010
var exponent = 1.5e3
var circle = 2 * pi
var color = Color.Red
var enabled = true
var furnaceHash = HASH("StructureFurnace")
var packedText = STR("Hello")`;

const expressionsExample = `var counter = 0
var previous = counter++ # previous = 0, counter = 1
var current = ++counter  # current = 2, counter = 2

var safe = d0.On && d0.Pressure > 0
var distance = sqrt(pow(3, 2) + pow(4, 2))
var limited = clamp(d0.Pressure, 0, 100)
var bits = ($F0 & $3C) >> 2`;

const scopeExample = `var value = 1

if true {
  var value = 2 # Shadows the outer variable
  value += 1
}

var result = value # result = 1`;

const constantsExample = `const factor = 10
const offset = pow(2, 3) + 1

var result = factor + offset
add r0 factor 2`;

const constantsOutput = `move r0 10
move r14 9
add r0 r0 r14
add r0 10 2`;

const definesExample = `use defines
const maxTemperature = 373.15

var limit = maxTemperature
add r0 maxTemperature 5`;

const definesOutput = `define maxTemperature 373.15
move r0 maxTemperature
add r0 maxTemperature 5`;

const globalConstantsExample = `use defines
const defaultTarget = 293.15
const alarmTarget = defaultTarget + 80

housing Main {
  var target = alarmTarget
}

housing Storage {
  var target = defaultTarget
}`;

const functionsExample = `func add(a, b) {
  return a + b
}

func normalize(value) begin
  if value < 0 {
    return 0
  }
  return add(value, value)
end

var result = normalize(3)
normalize(4)`;

const functionStateExample = `var calls = 0

func next() begin
  calls++
  if calls >= 3 {
    return calls
  }
  return # Returns 0
end

var first = next()  # 0
var second = next() # 0
var third = next()  # 3`;

const consoleExample = `var a = 555
var values = [1, 2, 3]

debug.log("Message", a)
debug.warn("Array", values, values[1], values.length)
debug.error("Sum", a + values[2])`;

const arraysExample = `var values = [10, 20, 30]
var index = 1

var first = values[0]
var selected = values[index]
values[index + 1] = selected * 2
values[0] += 5
values[2]++
var count = values.length

var sum = 0
for value in values {
  sum += value
}

var backwards = 0
for value in reverse values
  backwards = backwards * 10 + value
endfor`;

const arrayAverageExample = `var samples = [d0.Temperature, d1.Temperature, d2.Temperature]
var total = 0

for sample in samples {
  total += sample
}

var average = total / samples.length

for var i = 0; i < samples.length; i++ {
  if samples[i] > 373.15 {
    d3.On = true
  }
}`;

const devicesExample = `use alias
alias Sensor d0
alias Vent d1

var temperature = Sensor.Temperature
Vent.Setting = 75
Vent.Activate()
d0.Setting(temperature)`;

const batchDevicesExample = `var average = batch("StructureFurnace").read(Average, Temperature)
var total = batch("StructureFurnace").read(Sum, Temperature)
batch("StructureFurnace").write(Activate, 1)

var namedAverage = batch("StructureFurnace", "Furnace").read(Average, Temperature)
batch("StructureFurnace", "Furnace").write(Activate, 1)`;

const networkExample = `const dataPort = 0
var request = network(db, dataPort).read(3)
network(db, dataPort).write(3, 42)

var deviceId = network(db, dataPort).device(index)
var found = network(db, dataPort).hasDevice(index)
var initialized = network(db, dataPort).isValid(3)

if isConnected(d0) && canRead(d0, Temperature) {
  var temperature = d0.Temperature
}
var writable = canWrite(d1, On)
var numeric = isNumber(request)`;

const controlExample = `var value = 100

if value >= 100 {
  d0.On = false
} else if value > 50 {
  d0.On = true
} else {
  d0.On = false
}

while value > 0 {
  value--
  if value == 2 {
    continue
  }
}

for var i = 0; i < 10; i++ {
  d0.Setting(i)
}`;

const controlTerminatorExample = `var value = 5

if value > 0
  while value > 0
    value--
  endwhile
else
  value = 0
endif

for var i = 0; i < 3; i++
  d0.Setting(i)
endfor`;

const housingExample = `housing Main {
  remote Storage via d5

  while Storage.ready == 0 {
    yield
  }

  Storage.command = 20

  while Storage.response == 0 {
    yield
  }

  var received = Storage.response # 22
}

housing Storage {
  shared var ready = 0
  shared var command = 0
  shared var response = 0

  ready = 1

  while command == 0 {
    yield
  }

  response = command + 2
}`;

const completeExample = `use alias
use comment
use defines

alias Sensor d0
alias Fan d1

const target = 293.15
const hysteresis = 2

func shouldCool(temperature) {
  return temperature > target + hysteresis
}

var samples = [target, target, target]
var index = 0

while true {
  samples[index] = Sensor.Temperature
  index = (index + 1) % samples.length

  var total = 0
  for sample in samples {
    total += sample
  }
  var average = total / samples.length

  if shouldCool(average) {
    Fan.On = true
  } else if average < target - hysteresis {
    Fan.On = false
  }

  debug.log("Average", average)
  yield
}`;

const rawExample = `var value in r3 = 1
add value value 2
move r4 value
yield`;

const abiRows = [
  ["icxSpecAbiParameters", "icxSpecAbiParametersRule"],
  ["icxSpecAbiLocals", "icxSpecAbiLocalsRule"],
  ["icxSpecAbiResult", "icxSpecAbiResultRule"],
  ["icxSpecAbiPinned", "icxSpecAbiPinnedRule"],
  ["icxSpecAbiReturn", "icxSpecAbiReturnRule"],
  ["icxSpecAbiStack", "icxSpecAbiStackRule"],
  ["icxSpecAbiLayout", "icxSpecAbiLayoutRule"],
] as const;

const limitRows = [
  ["icxSpecLimitStack", "512"],
  ["icxSpecLimitLines", "128"],
  ["icxSpecLimitLineLength", "90"],
  ["icxSpecLimitBytes", "4096"],
] as const;

const Table: FC<{ headers: [string, string]; children: ReactNode }> = ({ headers, children }) => (
  <table>
    <thead>
      <tr>
        <th>{headers[0]}</th>
        <th>{headers[1]}</th>
      </tr>
    </thead>
    <tbody>{children}</tbody>
  </table>
);

export const IcxSpecification: FC<Props> = ({ t }) => (
  <>
    <h1>
      {t("icxSpecTitle")}
      <GuideBadge kind="new" until={badgeExpirations.icxSpecification.new} t={t} />
      <GuideBadge kind="updated" until={badgeExpirations.icxSpecification.updated} t={t} />
    </h1>
    <p className="subtitle">{t("icxSpecSubtitle")}</p>

    <nav className="card" aria-label={t("icxSpecContents")}>
      <strong>{t("icxSpecContents")}</strong>
      <ul>
        <li>
          <a href="#icx-spec-overview">{t("icxSpecOverviewTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-source">{t("icxSpecSourceTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-variables">{t("icxSpecVariablesTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-constants">{t("icxSpecConstantsTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-functions">{t("icxSpecFunctionsTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-console">{t("icxSpecConsoleTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-arrays">{t("icxSpecArraysTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-devices">{t("icxSpecDevicesTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-control">{t("icxSpecControlTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-housing">{t("icxSpecHousingTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-memory">{t("icxSpecMemoryTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-complete">{t("icxSpecCompleteTitle")}</a>
        </li>
        <li>
          <a href="#icx-spec-limits">{t("icxSpecLimitsTitle")}</a>
        </li>
      </ul>
    </nav>

    <h2 id="icx-spec-overview">{t("icxSpecOverviewTitle")}</h2>
    <p>
      <Html html={t("icxSpecOverviewDesc")} />
    </p>
    <pre>
      <code>{overviewExample}</code>
    </pre>

    <h2 id="icx-spec-source">{t("icxSpecSourceTitle")}</h2>
    <p>
      <Html html={t("icxSpecSourceDesc")} />
    </p>
    <h3>{t("icxSpecDirectivesTitle")}</h3>
    <ul>
      <li>
        <Html html={t("icxSpecUseAlias")} />
      </li>
      <li>
        <Html html={t("icxSpecUseComment")} />
      </li>
      <li>
        <Html html={t("icxSpecUseDefines")} />
      </li>
    </ul>
    <p>
      <Html html={t("icxSpecDirectivePlacement")} />
    </p>
    <pre>
      <code>{directivesExample}</code>
    </pre>
    <h3>{t("icxSpecGeneratedTitle")}</h3>
    <pre>
      <code>{directivesOutput}</code>
    </pre>
    <h3>{t("icxSpecRawTitle")}</h3>
    <p>
      <Html html={t("icxSpecRawDesc")} />
    </p>
    <pre>
      <code>{rawExample}</code>
    </pre>

    <h2 id="icx-spec-variables">{t("icxSpecVariablesTitle")}</h2>
    <p>
      <Html html={t("icxSpecVariablesDesc")} />
    </p>
    <pre>
      <code>{variablesExample}</code>
    </pre>
    <h3>{t("icxSpecValuesTitle")}</h3>
    <p>
      <Html html={t("icxSpecValuesDesc")} />
    </p>
    <pre>
      <code>{valuesExample}</code>
    </pre>
    <h3>{t("icxSpecOperatorsTitle")}</h3>
    <Table headers={[t("icxSpecColConstruct"), t("icxSpecColSyntax")]}>
      <tr>
        <td>{t("icxSpecOpArithmetic")}</td>
        <td>
          <code>+ - * / %</code>
        </td>
      </tr>
      <tr>
        <td>{t("icxSpecOpUnary")}</td>
        <td>
          <code>+ - ! ~</code>
        </td>
      </tr>
      <tr>
        <td>{t("icxSpecOpComparison")}</td>
        <td>
          <code>== != &lt; &lt;= &gt; &gt;=</code>
        </td>
      </tr>
      <tr>
        <td>{t("icxSpecOpLogic")}</td>
        <td>
          <code>! && ||</code>
        </td>
      </tr>
      <tr>
        <td>{t("icxSpecOpBits")}</td>
        <td>
          <code>& | ^ ~ &lt;&lt; &gt;&gt;</code>
        </td>
      </tr>
      <tr>
        <td>{t("icxSpecOpAssignment")}</td>
        <td>
          <code>= += -= *= /= %= ++ --</code>
        </td>
      </tr>
      <tr>
        <td>{t("icxSpecOpCalls")}</td>
        <td>
          <code>name(arg1, arg2)</code>
        </td>
      </tr>
    </Table>
    <p>
      <Html html={t("icxSpecExpressionsDesc")} />
    </p>
    <pre>
      <code>{expressionsExample}</code>
    </pre>
    <h3>{t("icxSpecScopeTitle")}</h3>
    <p>
      <Html html={t("icxSpecScopeDesc")} />
    </p>
    <pre>
      <code>{scopeExample}</code>
    </pre>

    <h2 id="icx-spec-constants">{t("icxSpecConstantsTitle")}</h2>
    <p>
      <Html html={t("icxSpecConstantsDesc")} />
    </p>
    <h3>{t("icxSpecConstantsInlineTitle")}</h3>
    <pre>
      <code>{constantsExample}</code>
    </pre>
    <h3>{t("icxSpecGeneratedTitle")}</h3>
    <pre>
      <code>{constantsOutput}</code>
    </pre>
    <h3>{t("icxSpecConstantsDefinesTitle")}</h3>
    <p>
      <Html html={t("icxSpecConstantsDefines")} />
    </p>
    <pre>
      <code>{definesExample}</code>
    </pre>
    <h3>{t("icxSpecGeneratedTitle")}</h3>
    <pre>
      <code>{definesOutput}</code>
    </pre>
    <p>
      <Html html={t("icxSpecConstantsExpressions")} />
    </p>
    <h3>{t("icxSpecConstantsGlobalTitle")}</h3>
    <p>
      <Html html={t("icxSpecConstantsGlobalDesc")} />
    </p>
    <pre>
      <code>{globalConstantsExample}</code>
    </pre>

    <h2 id="icx-spec-functions">{t("icxSpecFunctionsTitle")}</h2>
    <p>
      <Html html={t("icxSpecFunctionsDesc")} />
    </p>
    <pre>
      <code>{functionsExample}</code>
    </pre>
    <ul>
      <li>
        <Html html={t("icxSpecFunctionsSemantics")} />
      </li>
      <li>
        <Html html={t("icxSpecFunctionsScope")} />
      </li>
      <li>
        <Html html={t("icxSpecFunctionsRecursion")} />
      </li>
    </ul>
    <h3>{t("icxSpecFunctionStateTitle")}</h3>
    <p>
      <Html html={t("icxSpecFunctionStateDesc")} />
    </p>
    <pre>
      <code>{functionStateExample}</code>
    </pre>

    <h2 id="icx-spec-console">{t("icxSpecConsoleTitle")}</h2>
    <p>
      <Html html={t("icxSpecConsoleDesc")} />
    </p>
    <pre>
      <code>{consoleExample}</code>
    </pre>
    <ul>
      <li>
        <Html html={t("icxSpecConsoleValues")} />
      </li>
      <li>
        <Html html={t("icxSpecConsoleShared")} />
      </li>
      <li>
        <Html html={t("icxSpecConsoleNoCodegen")} />
      </li>
    </ul>

    <h2 id="icx-spec-arrays">{t("icxSpecArraysTitle")}</h2>
    <p>
      <Html html={t("icxSpecArraysDesc")} />
    </p>
    <pre>
      <code>{arraysExample}</code>
    </pre>
    <p>
      <Html html={t("icxSpecArraysIteration")} />
    </p>
    <p>
      <Html html={t("icxSpecArraysRules")} />
    </p>
    <h3>{t("icxSpecArraysAverageTitle")}</h3>
    <p>{t("icxSpecArraysAverageDesc")}</p>
    <pre>
      <code>{arrayAverageExample}</code>
    </pre>

    <h2 id="icx-spec-devices">{t("icxSpecDevicesTitle")}</h2>
    <p>
      <Html html={t("icxSpecDevicesDesc")} />
    </p>
    <pre>
      <code>{devicesExample}</code>
    </pre>
    <p>
      <Html html={t("icxSpecDevicesEnvironment")} />
    </p>
    <h3>{t("icxSpecBatchTitle")}</h3>
    <p>
      <Html html={t("icxSpecBatchDesc")} />
    </p>
    <pre>
      <code>{batchDevicesExample}</code>
    </pre>
    <p>
      <Html html={t("icxSpecBatchNamed")} />
    </p>
    <h3>{t("icxSpecNetworkTitle")}</h3>
    <p>
      <Html html={t("icxSpecNetworkDesc")} />
    </p>
    <pre>
      <code>{networkExample}</code>
    </pre>
    <p>
      <Html html={t("icxSpecNetworkChecks")} />
    </p>

    <h2 id="icx-spec-control">{t("icxSpecControlTitle")}</h2>
    <p>
      <Html html={t("icxSpecControlDesc")} />
    </p>
    <pre>
      <code>{controlExample}</code>
    </pre>
    <p>
      <Html html={t("icxSpecControlTerminators")} />
    </p>
    <pre>
      <code>{controlTerminatorExample}</code>
    </pre>
    <p>
      <Html html={t("icxSpecControlLoop")} />
    </p>

    <h2 id="icx-spec-housing">{t("icxSpecHousingTitle")}</h2>
    <p>
      <Html html={t("icxSpecHousingDesc")} />
    </p>
    <pre>
      <code>{housingExample}</code>
    </pre>
    <h3>{t("icxSpecSharedTitle")}</h3>
    <p>
      <Html html={t("icxSpecSharedDesc")} />
    </p>
    <p>
      <Html html={t("icxSpecRemoteDesc")} />
    </p>
    <p>
      <Html html={t("icxSpecHousingResult")} />
    </p>

    <h2 id="icx-spec-memory">{t("icxSpecMemoryTitle")}</h2>
    <p>
      <Html html={t("icxSpecMemoryDesc")} />
    </p>
    <h3>{t("icxSpecAbiTitle")}</h3>
    <Table headers={[t("icxSpecColElement"), t("icxSpecColRule")]}>
      {abiRows.map(([label, rule]) => (
        <tr key={label}>
          <td>{t(label)}</td>
          <td>
            <Html html={t(rule)} />
          </td>
        </tr>
      ))}
    </Table>

    <h2 id="icx-spec-complete">{t("icxSpecCompleteTitle")}</h2>
    <p>
      <Html html={t("icxSpecCompleteDesc")} />
    </p>
    <pre>
      <code>{completeExample}</code>
    </pre>

    <h2 id="icx-spec-limits">{t("icxSpecLimitsTitle")}</h2>
    <p>
      <Html html={t("icxSpecLimitsDesc")} />
    </p>
    <Table headers={[t("icxSpecColElement"), t("icxSpecColRule")]}>
      {limitRows.map(([label, value]) => (
        <tr key={label}>
          <td>{t(label)}</td>
          <td>
            <code>{value}</code>
          </td>
        </tr>
      ))}
    </Table>
    <h3>{t("icxSpecDiagnosticsTitle")}</h3>
    <p>
      <Html html={t("icxSpecDiagnosticsDesc")} />
    </p>
  </>
);
