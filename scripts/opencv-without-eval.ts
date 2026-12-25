import type { Plugin } from 'vite'

/**
 * OpenCV.js builds its bindings by compiling strings (`new Function`), which the desktop app's content security policy
 * refuses, so no picture could be read there. These are the same four functions written as ordinary closures.
 * Every replacement must match: a new OpenCV version that looks different stops the build instead of the app.
 */
const replacements: readonly { readonly from: string; readonly to: string; readonly code: string }[] = [
  {
    from: 'return new Function("body","return function "+name+"() {\\n"',
    to: '(body)}',
    code: 'return Object.defineProperty(function(){"use strict";return body.apply(this,arguments)},"name",{value:name})}',
  },
  {
    from: 'var args=[];for(var i=1;i<signature.length;++i){args.push("a"+i)}var name="dynCall_"',
    to: '(dynCall,rawFunction)}',
    code: 'var argCount=signature.length-1;return function(){var args=[rawFunction];for(var i=0;i<argCount;++i){args.push(arguments[i])}return dynCall.apply(null,args)}}',
  },
  {
    from: 'var argsList="";var argsListWired="";for(var i=0;i<argCount-2;++i)',
    to: 'var invokerFunction=new_(Function,args1).apply(null,args2);return invokerFunction}',
    code: 'return createNamedFunction(humanName,function(){'
      + 'if(arguments.length!==argCount-2){throwBindingError("function "+humanName+" called with "+arguments.length+" arguments, expected "+(argCount-2)+" args!")}'
      + 'var destructors=needsDestructorStack?[]:null;var wired=[];'
      + 'if(isClassMethodFunc){wired[1]=argTypes[1].toWireType(destructors,this)}'
      + 'for(var i=2;i<argCount;++i){wired[i]=argTypes[i].toWireType(destructors,arguments[i-2])}'
      + 'var rv=cppInvokerFunc.apply(null,[cppTargetFunc].concat(wired.slice(isClassMethodFunc?1:2)));'
      + 'if(needsDestructorStack){runDestructors(destructors)}'
      + 'else{for(var i=isClassMethodFunc?1:2;i<argCount;++i){if(argTypes[i].destructorFunction!==null){argTypes[i].destructorFunction(wired[i])}}}'
      + 'if(returns){return argTypes[0].fromWireType(rv)}})}',
  },
  {
    from: 'var params=["retType"];var args=[retType];var argsList="";',
    to: 'var invokerFunction=new_(Function,params).apply(null,args);return __emval_addMethodCaller(invokerFunction)}',
    code: 'return __emval_addMethodCaller(createNamedFunction("methodCaller_"+signatureName,function(handle,name,destructors,args){'
      + 'var values=[];var offset=0;'
      + 'for(var i=1;i<argCount;++i){values.push(types[i].readValueFromPointer(args+offset));offset+=types[i]["argPackAdvance"]}'
      + 'var rv=handle[name].apply(handle,values);'
      + 'for(var i=1;i<argCount;++i){if(types[i]["deleteObject"]){types[i].deleteObject(values[i-1])}}'
      + 'if(!retType.isVoid){return retType.toWireType(destructors,rv)}}))}',
  },
]

export function withoutEval(source: string): string {
  let code = source
  for (const { from, to, code: replacement } of replacements) {
    const start = code.indexOf(from)
    const end = start < 0 ? -1 : code.indexOf(to, start)
    if (end < 0 || code.indexOf(from, start + 1) >= 0) throw new Error(`OpenCV.js changed: cannot replace the code starting with ${from}`)
    code = code.slice(0, start) + replacement + code.slice(end + to.length)
  }
  if (/new Function\(|new_\(Function/.test(code)) throw new Error('OpenCV.js still compiles strings as code.')
  return code
}

export function opencvWithoutEval(): Plugin {
  return {
    name: 'kakeflow-opencv-without-eval',
    transform(code, id) {
      return /\/@techstark\/opencv-js\/dist\/opencv\.js(?:\?|$)/.test(id.replaceAll('\\', '/')) ? { code: withoutEval(code), map: null } : null
    },
  }
}
