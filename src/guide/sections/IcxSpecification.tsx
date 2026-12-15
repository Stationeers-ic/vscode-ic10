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

const variablesExample = `var pressure = d0.Pressure
var result = pressure * 10 + 2
var fixed in r5 = 42

result += 1
result--
var hash = HASH("Furnace")`;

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

const arraysExample = `var values = [10, 20, 30]
var index = 1
var selected = values[index]
values[index + 1] = selected * 2
var count = values.length

var sum = 0
for value in values {
  sum += value
}

for value in reverse values
  sum += value
endfor`;

const devicesExample = `use alias
alias Sensor d0
alias Vent d1

var temperature = Sensor.Temperature
Vent.Setting = 75
Vent.Activate()
d0.Setting(temperature)`;

const controlExample = `if value >= 100 {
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

const housingExample = `housing Main {
  remote Storage via d5
  Storage.command = 20
  var response = Storage.response
}

housing Storage {
  shared var command = 0
  shared var response = 0
  response = command + 2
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
          <a href="#icx-spec-functions">{t("icxSpecFunctionsTitle")}</a>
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
    </ul>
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
    <h3>{t("icxSpecOperatorsTitle")}</h3>
    <Table headers={[t("icxSpecColConstruct"), t("icxSpecColSyntax")]}>
      <tr>
        <td>{t("icxSpecOpArithmetic")}</td>
        <td>
          <code>+ - * / %</code>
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
