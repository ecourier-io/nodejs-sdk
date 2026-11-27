import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import jsdoc from "eslint-plugin-jsdoc";
import globals from "globals";

const exportedValue = "ExportNamedDeclaration > VariableDeclaration > VariableDeclarator";

export default tseslint.config(
  { ignores: [".*/**", "dist/**", "node_modules/**"] },
  eslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  { rules: { "max-len": ["error", { code: 100 }] } },
  {
    files: ["src/**/*.ts", "test/**/*.mts"],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
  },
  {
    files: ["src/**/*.ts"],
    plugins: { jsdoc },
    rules: {
      "jsdoc/require-param": [
        "error",
        {
          contexts: [
            "TSMethodSignature",
            "ClassDeclaration[id.name=EcourierClient] MethodDefinition",
            "ClassDeclaration[id.name=/Error$/] MethodDefinition",
            exportedValue + " > ObjectExpression > Property[method=true]",
          ],
        },
      ],
      "jsdoc/require-jsdoc": [
        "error",
        {
          contexts: [
            "ExportNamedDeclaration > FunctionDeclaration",
            "ExportNamedDeclaration > :matches(ClassDeclaration, TSInterfaceDeclaration)",
            "ExportNamedDeclaration[declaration.type=TSTypeAliasDeclaration]",
            "ExportNamedDeclaration[declaration.type=VariableDeclaration]",
            exportedValue + " > ObjectExpression > Property",
            exportedValue + " > TSAsExpression > ObjectExpression > Property",
            "ExportNamedDeclaration TSInterfaceBody > TSPropertySignature",
            "ExportNamedDeclaration TSInterfaceBody > TSMethodSignature",
            "ExportNamedDeclaration ClassBody > MethodDefinition:not([key.type=PrivateIdentifier])",
            "ExportNamedDeclaration PropertyDefinition:not([key.type=PrivateIdentifier])",
          ],
          exemptEmptyConstructors: false,
          exemptEmptyFunctions: false,
        },
      ],
    },
  },
);
